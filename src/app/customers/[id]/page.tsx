import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getScores, metrics, segments } from "@/lib/data";
import { predict } from "@/lib/predict";
import { Card, PageHeader, RiskBadge } from "@/components/ui";
import { int, money, pct } from "@/lib/format";
import type { ScoredCustomer } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return { title: `Customer #${(await params).id}` };
}

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const all = getScores();
  const c = all.find((x) => x.id === id);
  if (!c) notFound();

  const pred = predict(
    { creditScore: c.creditScore, geography: c.geography as "France", gender: c.gender as "Male", age: c.age, tenure: c.tenure, balance: c.balance, numProducts: c.numProducts, hasCrCard: c.hasCrCard, isActive: c.isActive, estimatedSalary: c.salary },
    c.id,
  );
  const byId = new Map(all.map((x) => [x.id, x]));
  const neighbours = pred.neighbours.map((n) => ({ ...n, c: byId.get(n.id)! }));
  const rank = all.filter((x) => x.prob > c.prob).length + 1;
  const reasons = whyRisky(c);

  return (
    <>
      <Link href="/customers" className="mb-4 inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" /> Back to register</Link>
      <PageHeader eyebrow={`Customer #${c.id}`} title={c.surname} right={<RiskBadge risk={c.risk} />}>
        {c.gender}, {c.age}, {c.geography} · {c.tenure} years with the bank · {c.numProducts} product{c.numProducts > 1 ? "s" : ""} ·{" "}
        {c.isActive ? "active member" : "inactive member"} · ranked #{int(rank)} of {int(all.length)} by risk
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Churn risk">
          <Gauge p={c.prob} threshold={metrics.model.threshold} />
          <dl className="mt-4 space-y-2 text-sm">
            <Row k="Out-of-sample score" v={pct(c.prob, 1)} />
            <Row k="Decision" v={c.prob >= metrics.model.threshold ? "Flag for retention" : "No action"} />
            <Row k="Actual outcome" v={c.churned ? "Churned" : "Stayed"} tone={c.churned ? "text-churn" : "text-stay"} />
            <Row k="Scored by" v={c.split === "test" ? "Final model (test set)" : "Out-of-fold CV model"} />
          </dl>
        </Card>

        <Card title="Profile">
          <dl className="space-y-2 text-sm">
            <Row k="Balance" v={c.balance ? money(c.balance) : "0"} />
            <Row k="Estimated salary" v={money(c.salary)} />
            <Row k="Credit score" v={String(c.creditScore)} />
            <Row k="Products held" v={String(c.numProducts)} />
            <Row k="Credit card" v={c.hasCrCard ? "Yes" : "No"} />
            <Row k="Active member" v={c.isActive ? "Yes" : "No"} />
          </dl>
        </Card>

        <Card title="Why this score" subtitle="Attributes of this customer that churn well above the 20% average across the whole book.">
          {reasons.length ? (
            <ul className="space-y-2.5">
              {reasons.map((r) => (
                <li key={r.label} className="flex items-center justify-between gap-3 text-sm">
                  <span>{r.label}</span>
                  <span className="tnum text-xs text-churn">{pct(r.rate, 0)} churn</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No strong churn drivers: a typical low-risk profile.</p>
          )}
        </Card>
      </div>

      <Card
        className="mt-4"
        title={`Nearest neighbours (${pred.neighbours.length} of ${pred.k} shown)`}
        subtitle={`KNN scores a customer by looking at the most similar customers in the training set. ${pct(pred.neighbourChurnRate, 0)} of this customer's ${pred.k} nearest neighbours churned.`}
      >
        <div className="scroll overflow-x-auto">
          <table className="w-full min-w-[680px]">
            <thead><tr className="border-b border-line"><th className="th">Neighbour</th><th className="th text-right">Distance</th><th className="th">Country</th><th className="th text-right">Age</th><th className="th text-right">Products</th><th className="th">Active</th><th className="th text-right">Balance</th><th className="th">Outcome</th></tr></thead>
            <tbody>
              {neighbours.map(({ id: nid, distance, churned, c: n }) => (
                <tr key={nid} className="border-b border-line/60">
                  <td className="td"><Link href={`/customers/${nid}`} className="hover:text-brand-soft">{n.surname}</Link> <span className="font-mono text-[11px] text-faint">#{nid}</span></td>
                  <td className="td tnum text-right">{distance.toFixed(3)}</td>
                  <td className="td">{n.geography}</td>
                  <td className="td tnum text-right">{n.age}</td>
                  <td className="td tnum text-right">{n.numProducts}</td>
                  <td className="td">{n.isActive ? "Yes" : "No"}</td>
                  <td className="td tnum text-right">{n.balance ? money(n.balance) : "0"}</td>
                  <td className="td text-xs">{churned ? <span className="text-churn">Churned</span> : <span className="text-stay">Stayed</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

// Risk factors present for this customer, each with its churn rate across the
// whole book (looked up from the SQL segment tables, not hard-coded).
function whyRisky(c: ScoredCustomer) {
  const rate = (dim: string, seg: string) => segments.drivers.find((r) => r.dimension === dim && r.segment === seg)?.churn_rate ?? 0;
  const overall = metrics.dataset.churnRate;
  const candidates = [
    { label: `Holds ${c.numProducts} product${c.numProducts > 1 ? "s" : ""}`, rate: rate("Products held", `${c.numProducts} product${c.numProducts > 1 ? "s" : ""}`) },
    { label: `Aged ${c.ageBand}`, rate: rate("Age band", c.ageBand) },
    { label: `Based in ${c.geography}`, rate: rate("Geography", c.geography) },
    { label: c.isActive ? "Active member" : "Inactive member", rate: rate("Activity", c.isActive ? "Active" : "Inactive") },
    { label: `${c.gender} customer`, rate: rate("Gender", c.gender) },
    { label: `Balance tier ${c.balanceTier}`, rate: rate("Balance tier", c.balanceTier) },
  ];
  return candidates.filter((x) => x.rate > overall * 1.15).sort((a, b) => b.rate - a.rate).slice(0, 5);
}

function Gauge({ p, threshold }: { p: number; threshold: number }) {
  const color = p >= 0.6 ? "#f2617a" : p >= threshold ? "#f5b544" : "#34d399";
  const r = 52;
  const len = Math.PI * r;
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 128 72" className="w-48">
        <path d={`M 12 64 A ${r} ${r} 0 0 1 116 64`} fill="none" stroke="#1e2738" strokeWidth="10" strokeLinecap="round" />
        <path d={`M 12 64 A ${r} ${r} 0 0 1 116 64`} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${len * p} ${len}`} />
      </svg>
      <div className="tnum -mt-8 text-3xl font-semibold" style={{ color }}>{(p * 100).toFixed(0)}%</div>
      <div className="text-xs text-muted">probability of churn</div>
    </div>
  );
}

function Row({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line/60 pb-2">
      <dt className="text-muted">{k}</dt>
      <dd className={`tnum text-right font-medium ${tone ?? ""}`}>{v}</dd>
    </div>
  );
}
