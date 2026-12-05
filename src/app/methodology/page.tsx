import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Database, FlaskConical, GitBranch, LineChart, ShieldCheck, Server } from "lucide-react";
import { metrics } from "@/lib/data";
import { Card, PageHeader } from "@/components/ui";
import { int, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Methodology" };

const SQL_FILES = [
  { file: "01_staging.sql", title: "Staging & data quality", desc: "Typed, snake_case table from the raw CSV, plus a data-quality report." },
  { file: "02_split.sql", title: "Stratified train/test split", desc: "Deterministic hash-based 80/20 split that preserves the churn rate." },
  { file: "03_features.sql", title: "Feature engineering & scaling", desc: "One-hot encoding, domain features, then z-scoring with train-only statistics via UNPIVOT." },
  { file: "04_segments.sql", title: "Segmentation", desc: "Driver tables, heatmap, value × engagement and GROUP BY CUBE risk segments." },
];

export default function Methodology() {
  const m = metrics;
  const sql = SQL_FILES.map((f) => ({ ...f, body: readFileSync(join(process.cwd(), "sql", f.file), "utf8") }));
  const steps = [
    { icon: Database, title: "Ingest & validate", body: `${int(m.dataset.rows)} rows loaded into DuckDB · ${m.dataset.duplicateIds} duplicate IDs · ${m.dataset.rowsWithNulls} rows with nulls · ${pct(m.dataset.churnRate, 1)} churn.` },
    { icon: GitBranch, title: "SQL feature prep", body: `${m.featureSelection.candidates} candidate features engineered in SQL; scaled with train-only means and standard deviations.` },
    { icon: FlaskConical, title: "Select & tune", body: `Backward feature elimination → ${m.featureSelection.selected.length} features; k ∈ 3…129 × {uniform, distance} with ${m.model.folds}-fold stratified CV.` },
    { icon: LineChart, title: "Evaluate", body: `Final model scored once on ${int(m.dataset.test)} held-out customers: ROC-AUC ${m.test.rocAuc.toFixed(3)}, PR-AUC ${m.test.prAuc.toFixed(3)}, F1 ${m.test.f1.toFixed(3)}.` },
    { icon: Server, title: "Serve", body: "JSON artifacts power the Next.js dashboard; a Node API route runs live KNN scoring for single and batch predictions." },
  ];

  return (
    <>
      <PageHeader eyebrow="Methodology" title="How the model was built">
        An end-to-end, reproducible pipeline: <code className="rounded bg-panel2 px-1.5 py-0.5 font-mono text-xs">npm run pipeline</code> re-runs the SQL,
        re-trains and re-evaluates the model, and regenerates every number on this site from the raw CSV.
      </PageHeader>

      <div className="grid gap-3 md:grid-cols-5">
        {steps.map((s, i) => (
          <div key={s.title} className="card card-pad relative">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand/15 text-brand-soft"><s.icon className="h-4 w-4" /></span>
              <span className="text-[11px] font-semibold text-faint">STEP {i + 1}</span>
            </div>
            <h3 className="mt-3 text-sm font-semibold">{s.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">{s.body}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Modelling decisions">
          <ul className="space-y-3 text-sm leading-relaxed">
            <Li t="Why KNN?">A transparent, non-parametric baseline: every prediction is explained by real, similar customers, which retention teams can inspect. It beat a regularised logistic regression on held-out ROC-AUC ({m.test.rocAuc.toFixed(3)} vs {m.baselines.find((b) => b.name.startsWith("Logistic"))!.rocAuc.toFixed(3)}).</Li>
            <Li t="Scaling">KNN is distance-based, so every feature is z-scored. Means and standard deviations come from the training split only.</Li>
            <Li t="Feature selection">Irrelevant dimensions dilute distances. Greedy backward elimination inside CV removed {m.featureSelection.dropped.map((d) => d.label.toLowerCase()).join(", ")}.</Li>
            <Li t="Choosing k">Swept k from 3 to 129 for both uniform and 1/distance voting; chose k = {m.model.k} ({m.model.weighting}) by mean CV ROC-AUC ({m.model.cvAuc.toFixed(4)} ± {m.model.cvAucStd.toFixed(4)}).</Li>
            <Li t="Decision threshold">Tuned to maximise F1 on out-of-fold training predictions ({m.model.threshold}), not 0.5, because churners are only 20% of customers.</Li>
            <Li t="Evaluation">One untouched test set, scored once. Reported with ROC-AUC, PR-AUC, calibration, gains/lift and permutation importance alongside accuracy.</Li>
          </ul>
        </Card>
        <Card title="Leakage controls & limitations">
          <ul className="space-y-3 text-sm leading-relaxed">
            <Li t="No test leakage" icon={ShieldCheck}>Scaling statistics, feature selection, k, weighting and threshold were all decided on training data only.</Li>
            <Li t="Out-of-sample scores everywhere" icon={ShieldCheck}>The risk register shows test-set scores from the final model and out-of-fold CV scores for training customers.</Li>
            <Li t="Deterministic" icon={ShieldCheck}>Hash-based split and seeded randomness give identical results on every run.</Li>
            <Li t="Snapshot data">The dataset is a single snapshot without timestamps, so this predicts churn status rather than time-to-churn. A production model would use rolling time windows.</Li>
            <Li t="Correlation, not causation">What-if scenarios show how the model&apos;s score moves, not the causal effect of an intervention. That needs an experiment.</Li>
            <Li t="Currency">Balances are shown in euros (customers are in France, Germany and Spain); the source dataset does not state a currency.</Li>
          </ul>
        </Card>
      </div>

      <Card className="mt-4" title="SQL feature preparation" subtitle="The exact SQL the pipeline runs in DuckDB.">
        <div className="space-y-3">
          {sql.map((f) => (
            <details key={f.file} className="group rounded-lg border border-line bg-panel2/40" open={f.file === "03_features.sql"}>
              <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="font-mono text-xs text-brand-soft">sql/{f.file}</span>
                  <span className="ml-3 text-sm font-medium">{f.title}</span>
                  <span className="mt-0.5 block text-xs text-muted sm:ml-3 sm:mt-0 sm:inline">{f.desc}</span>
                </span>
                <span className="text-xs text-muted group-open:hidden">Show</span>
                <span className="hidden text-xs text-muted group-open:inline">Hide</span>
              </summary>
              <pre className="overflow-x-auto border-t border-line bg-bg p-4 font-mono text-[12px] leading-relaxed text-[#c5d0e6]">{f.body.trim()}</pre>
            </details>
          ))}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Dataset">
          <p className="text-sm leading-relaxed text-muted">
            <span className="text-ink">Bank Customer Churn</span> (<code className="font-mono text-xs">Churn_Modelling.csv</code>): {int(m.dataset.rows)} customers of a European retail bank with demographics, account
            attributes and a binary <code className="font-mono text-xs">Exited</code> label. A widely used public benchmark dataset for churn modelling.
          </p>
        </Card>
        <Card title="Stack">
          <div className="flex flex-wrap gap-2">
            {["DuckDB (SQL)", "TypeScript", "KNN (from scratch)", "Next.js 16 App Router", "React 19", "Recharts", "Tailwind CSS", "Vercel"].map((t) => (
              <span key={t} className="chip">{t}</span>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

function Li({ t, children, icon: Icon }: { t: string; children: React.ReactNode; icon?: typeof ShieldCheck }) {
  return (
    <li className="flex gap-3">
      {Icon ? <Icon className="mt-0.5 h-4 w-4 shrink-0 text-stay" /> : <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />}
      <span><b className="font-semibold">{t}.</b> <span className="text-muted">{children}</span></span>
    </li>
  );
}
