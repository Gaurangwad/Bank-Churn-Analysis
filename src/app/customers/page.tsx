import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { getScores, metrics } from "@/lib/data";
import { PageHeader, ProbBar, RiskBadge } from "@/components/ui";
import { int, money, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Risk register" };
export const dynamic = "force-dynamic";

const PAGE = 25;
type SP = Record<string, string | undefined>;

export default async function Customers({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const risk = sp.risk ?? "";
  const geo = sp.geo ?? "";
  const outcome = sp.outcome ?? "";
  const sort = sp.sort ?? "risk";
  const page = Math.max(1, Number(sp.page) || 1);

  let rows = getScores().filter(
    (c) =>
      (!q || String(c.id).includes(q) || c.surname.toLowerCase().includes(q)) &&
      (!risk || c.risk === risk) &&
      (!geo || c.geography === geo) &&
      (!outcome || (outcome === "churned" ? c.churned : !c.churned)),
  );
  rows = [...rows].sort((a, b) =>
    sort === "balance" ? b.balance - a.balance : sort === "age" ? b.age - a.age : b.prob - a.prob || b.balance - a.balance,
  );
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const slice = rows.slice((page - 1) * PAGE, page * PAGE);
  const balance = rows.reduce((s, c) => s + c.balance, 0);
  const observed = rows.length ? rows.filter((c) => c.churned).length / rows.length : 0;
  const expected = rows.length ? rows.reduce((s, c) => s + c.prob, 0) / rows.length : 0;
  const href = (o: SP) => {
    const p = new URLSearchParams(Object.entries({ q: sp.q, risk, geo, outcome, sort, ...o }).filter(([, v]) => v) as [string, string][]);
    return `/customers?${p}`;
  };

  return (
    <>
      <PageHeader eyebrow="Risk register" title="Every customer, ranked by churn risk">
        Scores are out-of-sample: test customers are scored by the final model; training customers by their out-of-fold
        cross-validation prediction, so no customer is scored by a model that saw their own outcome. High ≥ 60%,
        Medium ≥ {pct(metrics.model.threshold, 0)} (the decision threshold).
      </PageHeader>

      <form className="card card-pad grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.6fr_repeat(4,1fr)_auto]" action="/customers">
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-faint" />
          <input name="q" defaultValue={sp.q} placeholder="Search customer ID or surname" className="input pl-9" />
        </label>
        <Select name="risk" value={risk} options={[["", "All risk levels"], ["High", "High risk"], ["Medium", "Medium risk"], ["Low", "Low risk"]]} />
        <Select name="geo" value={geo} options={[["", "All countries"], ["France", "France"], ["Germany", "Germany"], ["Spain", "Spain"]]} />
        <Select name="outcome" value={outcome} options={[["", "Any outcome"], ["churned", "Actually churned"], ["stayed", "Actually stayed"]]} />
        <Select name="sort" value={sort} options={[["risk", "Sort: risk"], ["balance", "Sort: balance"], ["age", "Sort: age"]]} />
        <button className="btn-primary">Apply</button>
      </form>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Mini k="Customers" v={int(total)} />
        <Mini k="Balances" v={money(balance)} />
        <Mini k="Predicted churn" v={pct(expected, 1)} />
        <Mini k="Actual churn" v={pct(observed, 1)} />
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="scroll overflow-x-auto">
          <table className="w-full min-w-[860px]">
            <thead className="bg-panel2/60">
              <tr>
                <th className="th">Customer</th><th className="th">Country</th><th className="th text-right">Age</th><th className="th text-right">Products</th>
                <th className="th">Active</th><th className="th text-right">Balance</th><th className="th">Churn risk</th><th className="th">Band</th><th className="th">Actual</th>
              </tr>
            </thead>
            <tbody>
              {slice.map((c) => (
                <tr key={c.id} className="border-t border-line/70 transition hover:bg-panel2/50">
                  <td className="td">
                    <Link href={`/customers/${c.id}`} className="font-medium hover:text-brand-soft">{c.surname}</Link>
                    <div className="font-mono text-[11px] text-faint">#{c.id}</div>
                  </td>
                  <td className="td">{c.geography}</td>
                  <td className="td tnum text-right">{c.age}</td>
                  <td className="td tnum text-right">{c.numProducts}</td>
                  <td className="td">{c.isActive ? <span className="text-stay">Yes</span> : <span className="text-muted">No</span>}</td>
                  <td className="td tnum text-right">{c.balance ? money(c.balance) : <span className="text-faint">0</span>}</td>
                  <td className="td"><ProbBar p={c.prob} threshold={metrics.model.threshold} /></td>
                  <td className="td"><RiskBadge risk={c.risk} /></td>
                  <td className="td text-xs">{c.churned ? <span className="text-churn">Churned</span> : <span className="text-muted">Stayed</span>}</td>
                </tr>
              ))}
              {slice.length === 0 && (
                <tr><td colSpan={9} className="td py-12 text-center text-muted">No customers match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-muted">
          <span>Showing {total ? (page - 1) * PAGE + 1 : 0}–{Math.min(page * PAGE, total)} of {int(total)}</span>
          <div className="flex items-center gap-2">
            <PageLink href={href({ page: String(page - 1) })} disabled={page <= 1}><ChevronLeft className="h-4 w-4" /></PageLink>
            <span className="tnum">Page {page} / {pages}</span>
            <PageLink href={href({ page: String(page + 1) })} disabled={page >= pages}><ChevronRight className="h-4 w-4" /></PageLink>
          </div>
        </div>
      </div>
    </>
  );
}

function Select({ name, value, options }: { name: string; value: string; options: [string, string][] }) {
  return (
    <select name={name} defaultValue={value} className="input">
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
function Mini({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg border border-line bg-panel px-4 py-3">
      <div className="text-[11px] uppercase tracking-wider text-muted">{k}</div>
      <div className="tnum mt-0.5 font-semibold">{v}</div>
    </div>
  );
}
function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  return disabled ? (
    <span className="rounded-md border border-line p-1.5 opacity-30">{children}</span>
  ) : (
    <Link href={href} className="rounded-md border border-line p-1.5 hover:border-brand hover:text-ink">{children}</Link>
  );
}
