import Link from "next/link";
import { ArrowRight, TrendingDown, Users, Wallet, Target, Lightbulb } from "lucide-react";
import { metrics, segments, driver, getScores } from "@/lib/data";
import { Card, PageHeader, Stat } from "@/components/ui";
import { DriverBars, RiskHistogram } from "@/components/charts";
import { money, pct, int } from "@/lib/format";

export default function Overview() {
  const m = metrics;
  const b = m.business;
  const overall = b.churnRate;
  const geo = driver("Geography");
  const age = driver("Age band");
  const products = driver("Products held");
  const activity = driver("Activity");
  const gender = driver("Gender");

  // Risk distribution of out-of-sample probabilities, by actual outcome.
  const scores = getScores();
  const bins = Array.from({ length: 10 }, (_, i) => ({ bin: `${i * 10}–${i * 10 + 10}%`, lo: i / 10, stayed: 0, churned: 0 }));
  for (const s of scores) {
    const b2 = bins[Math.min(9, Math.floor(s.prob * 10))];
    s.churned ? b2.churned++ : b2.stayed++;
  }

  // Auto-generated insights, straight from the SQL segment tables.
  const de = geo.find((g) => g.segment === "Germany")!;
  const fr = geo.find((g) => g.segment === "France")!;
  const inactive = activity.find((a) => a.segment === "Inactive")!;
  const active = activity.find((a) => a.segment === "Active")!;
  const p2 = products.find((p) => p.segment === "2 products")!;
  const p34 = products.filter((p) => p.segment.startsWith("3") || p.segment.startsWith("4"));
  const p34Rate = p34.reduce((s, p) => s + p.churned, 0) / p34.reduce((s, p) => s + p.customers, 0);
  const peakAge = [...age].sort((a, z) => z.churn_rate - a.churn_rate)[0];
  const female = gender.find((g) => g.segment === "Female")!;
  const male = gender.find((g) => g.segment === "Male")!;
  const top = segments.topRisk[0];

  const insights = [
    { title: `Customers holding 3–4 products churn at ${pct(p34Rate, 0)}`, body: `versus ${pct(p2.churn_rate, 1)} for 2 products. Over-selling, not under-selling, is the sharpest churn signal in the book.` },
    { title: `${peakAge.segment}-year-olds churn at ${pct(peakAge.churn_rate, 1)}`, body: `${(peakAge.churn_rate / overall).toFixed(1)}× the portfolio average. Churn rises steeply from the 40s and peaks before retirement age.` },
    { title: `Germany churns ${(de.churn_rate / fr.churn_rate).toFixed(1)}× more than France`, body: `${pct(de.churn_rate, 1)} vs ${pct(fr.churn_rate, 1)}. Germany is also the strongest geographic signal in the model's feature importance.` },
    { title: `Inactive members churn ${(inactive.churn_rate / active.churn_rate).toFixed(1)}× more`, body: `${pct(inactive.churn_rate, 1)} vs ${pct(active.churn_rate, 1)}. Engagement is cheap to measure and an early warning. Women also churn more (${pct(female.churn_rate, 1)} vs ${pct(male.churn_rate, 1)}).` },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Portfolio overview"
        title="Who is leaving the bank, and what it costs"
        right={<Link href="/customers?risk=High" className="btn-primary">Open high-risk register <ArrowRight className="h-4 w-4" /></Link>}
      >
        {int(b.customers)} retail customers across France, Germany and Spain. Every customer is scored out-of-sample by a
        cross-validated KNN model (ROC-AUC {m.test.rocAuc.toFixed(3)} on a held-out test set).
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Churn rate" value={pct(overall, 1)} tone="churn" sub={<><TrendingDown className="mr-1 inline h-3.5 w-3.5" />{int(b.churned)} of {int(b.customers)} customers exited</>} />
        <Stat label="Balance lost to churn" value={money(b.churnedBalance)} tone="warn" sub={`${pct(b.churnedBalance / b.totalBalance, 1)} of the ${money(b.totalBalance)} deposit book`} />
        <Stat label="High-risk customers" value={int(b.highRiskCount)} tone="churn" sub={<><Wallet className="mr-1 inline h-3.5 w-3.5" />{money(b.highRiskBalance)} in balances, plus {int(b.mediumRiskCount)} medium-risk</>} />
        <Stat label="Targeting efficiency" value={pct(b.top20Capture, 0)} tone="stay" sub={<><Target className="mr-1 inline h-3.5 w-3.5" />of churners reached by contacting the riskiest 20% ({b.top20Lift.toFixed(1)}× random)</>} />
      </div>

      <Card className="mt-4" title="Key findings" subtitle="Generated from the SQL segmentation tables on every pipeline run.">
        <div className="grid gap-3 md:grid-cols-2">
          {insights.map((i) => (
            <div key={i.title} className="flex gap-3 rounded-lg border border-line bg-panel2/60 p-4">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              <div>
                <div className="text-sm font-semibold">{i.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{i.body}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Churn by products held" subtitle="Red = more than 1.25× the average, green = below 0.8×.">
          <DriverBars data={products} overall={overall} />
        </Card>
        <Card title="Churn by age band">
          <DriverBars data={age} overall={overall} />
        </Card>
        <Card title="Churn by geography">
          <DriverBars data={geo} overall={overall} />
        </Card>
        <Card title="Churn by membership activity">
          <DriverBars data={activity} overall={overall} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Score distribution by actual outcome" subtitle="Out-of-sample churn probabilities for all 10,000 customers. Stayers pile up at low scores and churners spread to the right: the further apart the two shapes, the better the model separates them.">
          <RiskHistogram data={bins} threshold={m.model.threshold} />
        </Card>
        <Card
          className="lg:col-span-2"
          title="Riskiest segments"
          subtitle="Two-attribute segments (150+ customers) from GROUP BY CUBE."
          right={<Link href="/segments" className="whitespace-nowrap text-xs text-brand-soft hover:underline">All segments</Link>}
        >
          <ul className="space-y-2.5">
            {segments.topRisk.slice(0, 6).map((s) => (
              <li key={s.segment} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm">{s.segment}</div>
                  <div className="text-[11px] text-muted">{int(s.customers)} customers · {s.lift.toFixed(1)}× lift</div>
                </div>
                <span className="tnum shrink-0 text-sm font-semibold text-churn">{pct(s.churn_rate, 0)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
            <Users className="mr-1 inline h-3 w-3" />
            Top segment: <span className="text-ink">{top.segment}</span> churns at {pct(top.churn_rate, 0)}, {top.lift.toFixed(1)}× the average.
          </p>
        </Card>
      </div>
    </>
  );
}
