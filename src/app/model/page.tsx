import type { Metadata } from "next";
import { metrics } from "@/lib/data";
import { Card, PageHeader, Stat } from "@/components/ui";
import { CalibrationChart, CvChart, GainsChart, ImportanceChart, LiftChart, PrChart, RocChart } from "@/components/charts";
import { pct, int } from "@/lib/format";

export const metadata: Metadata = { title: "Model performance" };

export default function ModelPage() {
  const m = metrics;
  const t = m.test;
  const lr = m.baselines.find((b) => b.name.startsWith("Logistic"))!;
  const maj = m.baselines.find((b) => b.name.startsWith("Majority"))!;
  const bestCv = m.cvCurve.find((c) => c.k === m.model.k)!;

  return (
    <>
      <PageHeader eyebrow="Model performance" title={`KNN classifier · k = ${m.model.k}, ${m.model.weighting}-weighted`}>
        All metrics below are measured on a <b className="text-ink">held-out test set of {int(m.dataset.test)} customers</b> the model never
        saw during training, feature selection or tuning. Hyper-parameters were chosen with stratified {m.model.folds}-fold cross-validation
        on the {int(m.dataset.train)}-customer training split (CV ROC-AUC {m.model.cvAuc.toFixed(3)} ± {m.model.cvAucStd.toFixed(3)}).
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="ROC-AUC" value={t.rocAuc.toFixed(3)} tone="brand" sub={`vs ${lr.rocAuc.toFixed(3)} logistic regression · 0.500 chance`} />
        <Stat label="PR-AUC" value={t.prAuc.toFixed(3)} tone="brand" sub={`${(t.prAuc / m.dataset.churnRate).toFixed(1)}× the ${pct(m.dataset.churnRate, 1)} base rate`} />
        <Stat label="Recall (churners caught)" value={pct(t.recall, 1)} tone="stay" sub={`${t.tp} of ${t.tp + t.fn} test churners flagged at threshold ${m.model.threshold}`} />
        <Stat label="Precision" value={pct(t.precision, 1)} tone="warn" sub={`${pct(t.precision, 0)} of flagged customers really churn (base rate ${pct(m.dataset.churnRate, 0)})`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Model comparison on the test set" subtitle="KNN beats a regularised logistic-regression baseline on ranking quality (ROC-AUC), accuracy, precision and F1.">
          <div className="scroll overflow-x-auto">
            <table className="w-full min-w-[520px]">
              <thead><tr className="border-b border-line"><th className="th">Model</th><th className="th text-right">ROC-AUC</th><th className="th text-right">Accuracy</th><th className="th text-right">Precision</th><th className="th text-right">Recall</th><th className="th text-right">F1</th></tr></thead>
              <tbody>
                {m.baselines.map((b) => {
                  const isKnn = b.name.startsWith("KNN");
                  return (
                    <tr key={b.name} className={isKnn ? "bg-brand/10" : "border-b border-line/60"}>
                      <td className="td font-medium">{b.name}{isKnn && <span className="ml-2 rounded bg-brand/25 px-1.5 py-0.5 text-[10px] text-brand-soft">selected</span>}</td>
                      <td className="td tnum text-right">{b.rocAuc.toFixed(3)}</td>
                      <td className="td tnum text-right">{pct(b.accuracy, 1)}</td>
                      <td className="td tnum text-right">{b.precision ? pct(b.precision, 1) : "—"}</td>
                      <td className="td tnum text-right">{b.recall ? pct(b.recall, 1) : "—"}</td>
                      <td className="td tnum text-right">{b.f1 ? b.f1.toFixed(3) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Accuracy alone is misleading here: predicting &ldquo;no churn&rdquo; for everyone already scores {pct(maj.accuracy, 1)}. That&apos;s why the
            model is selected on ROC-AUC and the decision threshold is tuned for F1.
          </p>
        </Card>

        <Card title="Confusion matrix" subtitle={`Threshold ${m.model.threshold}, chosen to maximise F1 on out-of-fold training predictions.`}>
          <div className="grid grid-cols-[auto_1fr_1fr] gap-1.5 text-center text-xs">
            <div />
            <div className="pb-1 text-muted">Predicted stay</div>
            <div className="pb-1 text-muted">Predicted churn</div>
            <div className="flex items-center pr-2 text-muted">Stayed</div>
            <Cell n={t.tn} label="True negative" tone="stay" />
            <Cell n={t.fp} label="False positive" tone="warn" />
            <div className="flex items-center pr-2 text-muted">Churned</div>
            <Cell n={t.fn} label="False negative" tone="churn" />
            <Cell n={t.tp} label="True positive" tone="stay" />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <Row k="Accuracy" v={pct(t.accuracy, 1)} />
            <Row k="F1 score" v={t.f1.toFixed(3)} />
            <Row k="Specificity" v={pct(t.specificity, 1)} />
            <Row k="Balanced acc." v={pct(t.balancedAccuracy, 1)} />
            <Row k="Log loss" v={t.logLoss.toFixed(3)} />
            <Row k="Brier score" v={t.brier.toFixed(3)} />
          </dl>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="ROC curve" subtitle="How well the model ranks churners above non-churners across every threshold.">
          <RocChart data={m.roc} auc={t.rocAuc} />
        </Card>
        <Card title="Precision–recall curve" subtitle="The better view for an imbalanced target (20% churn).">
          <PrChart data={m.pr} base={m.dataset.churnRate} />
        </Card>
        <Card title="Choosing k: cross-validated ROC-AUC" subtitle={`Small k overfits (noisy), large k underfits. Distance weighting wins; k = ${m.model.k} peaks at ${bestCv.distance.toFixed(4)}.`}>
          <CvChart data={m.cvCurve} k={m.model.k} auc={bestCv.distance} />
        </Card>
        <Card title="Cumulative gains" subtitle={`Contacting the riskiest 20% of customers reaches ${pct(m.business.top20Capture, 0)} of all churners. Random outreach would reach 20%.`}>
          <GainsChart data={m.gains} />
        </Card>
        <Card title="Lift by risk decile" subtitle={`The riskiest decile churns at ${m.gains[0].rate.toFixed(1)}× the average, so ${pct(m.business.top10Precision, 0)} of those customers actually leave.`}>
          <LiftChart data={m.gains} />
        </Card>
        <Card title="Calibration" subtitle="Predicted probabilities vs observed churn rates. Points near the diagonal mean the scores can be read as real probabilities.">
          <CalibrationChart data={m.calibration} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Permutation feature importance" subtitle="Drop in test ROC-AUC when one feature is randomly shuffled (mean ± std over 3 shuffles). KNN has no coefficients, so this is how its drivers are measured.">
          <ImportanceChart data={m.importance} />
        </Card>
        <Card className="lg:col-span-2" title="Feature selection" subtitle={`Greedy backward elimination inside cross-validation, from ${m.featureSelection.candidates} SQL-engineered candidates down to ${m.featureSelection.selected.length}.`}>
          <ol className="space-y-2 text-sm">
            {m.featureSelection.log.map((s, i) => (
              <li key={s.removed} className="flex items-center justify-between gap-3">
                <span className={i === 0 ? "text-muted" : ""}>{i === 0 ? "Start: all features" : <>Removed <b className="font-medium">{s.removed}</b></>}</span>
                <span className="tnum text-xs text-brand-soft">CV AUC {s.cvAuc.toFixed(4)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-muted">
            Removing noisy dimensions makes distances more meaningful, which is the classic &ldquo;curse of dimensionality&rdquo; fix for KNN.
            Kept: {m.featureSelection.selected.map((f) => f.label).join(", ")}.
          </p>
        </Card>
      </div>
    </>
  );
}

function Cell({ n, label, tone }: { n: number; label: string; tone: "stay" | "warn" | "churn" }) {
  const c = { stay: "border-stay/30 bg-stay/10 text-stay", warn: "border-warn/30 bg-warn/10 text-warn", churn: "border-churn/30 bg-churn/10 text-churn" }[tone];
  return (
    <div className={`rounded-lg border px-2 py-4 ${c}`}>
      <div className="tnum text-2xl font-semibold">{n.toLocaleString()}</div>
      <div className="mt-0.5 text-[10px] uppercase tracking-wide opacity-80">{label}</div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between border-b border-line/60 pb-1.5">
      <dt className="text-muted">{k}</dt>
      <dd className="tnum font-medium">{v}</dd>
    </div>
  );
}
