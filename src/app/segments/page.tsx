import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { metrics, segments, driver, ORDER } from "@/lib/data";
import { Card, PageHeader } from "@/components/ui";
import { DriverBars } from "@/components/charts";
import { int, money, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Segments" };

// Diverging scale around the portfolio average: teal below, red above.
function heat(rate: number, avg: number) {
  if (rate <= avg) {
    const t = 1 - rate / avg; // 0 at avg → 1 at 0%
    return `hsl(165 ${30 + 30 * t}% ${16 + 8 * t}%)`;
  }
  const t = Math.min(1, (rate - avg) / (0.7 - avg));
  return `hsl(350 ${45 + 30 * t}% ${20 + 18 * t}%)`;
}

export default function SegmentsPage() {
  const overall = metrics.dataset.churnRate;
  const geos = ORDER.Geography;
  const ages = ORDER["Age band"];
  const tiers = ORDER["Balance tier"];
  const cell = (g: string, a: string) => segments.geoAge.find((r) => r.geography === g && r.age_band === a);
  const ve = (t: string, act: string) => segments.valueEngagement.find((r) => r.balance_tier === t && r.activity === act);
  const topLoss = [...segments.valueEngagement].sort((x, y) => (y.churned_balance ?? 0) - (x.churned_balance ?? 0))[0];
  const hot = [...segments.geoAge].sort((x, y) => y.churn_rate - x.churn_rate)[0];
  const sql = readFileSync(join(process.cwd(), "sql/04_segments.sql"), "utf8");
  const cubeSql = sql.slice(sql.indexOf("CREATE OR REPLACE TABLE top_risk_segments"));

  return (
    <>
      <PageHeader eyebrow="Segmentation" title="Where churn concentrates">
        Every table on this page is a SQL view in <code className="rounded bg-panel2 px-1.5 py-0.5 font-mono text-xs">sql/04_segments.sql</code>,
        computed in DuckDB over the full {int(metrics.dataset.rows)}-customer book. Portfolio churn rate: {pct(overall, 1)}.
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Geography × age band" subtitle={`Churn rate per cell, with customer count. Hottest pocket: ${hot.geography}, age ${hot.age_band}, at ${pct(hot.churn_rate, 0)}.`}>
          <div className="scroll overflow-x-auto">
            <table className="w-full min-w-[460px] border-separate border-spacing-1.5">
              <thead>
                <tr><th className="th" />{ages.map((a) => <th key={a} className="th text-center">{a}</th>)}</tr>
              </thead>
              <tbody>
                {geos.map((g) => (
                  <tr key={g}>
                    <td className="pr-2 text-sm font-medium">{g}</td>
                    {ages.map((a) => {
                      const c = cell(g, a);
                      return (
                        <td key={a} className="rounded-lg p-0 text-center" style={{ background: c ? heat(c.churn_rate, overall) : undefined }}>
                          <div className="px-2 py-3">
                            <div className="tnum text-sm font-semibold text-white">{c ? pct(c.churn_rate, 0) : "—"}</div>
                            <div className="tnum text-[10px] text-white/60">{c ? int(c.customers) : ""}</div>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Value × engagement" subtitle={`Balance tier vs activity. The biggest pool of lost money: ${topLoss.activity.toLowerCase()} customers holding ${topLoss.balance_tier}, who churn at ${pct(topLoss.churn_rate, 0)} and took ${money(topLoss.churned_balance ?? 0)} with them.`}>
          <div className="scroll overflow-x-auto">
            <table className="w-full min-w-[460px]">
              <thead>
                <tr className="border-b border-line">
                  <th className="th">Balance tier</th>
                  <th className="th text-right">Active churn</th>
                  <th className="th text-right">Inactive churn</th>
                  <th className="th text-right">Balance lost</th>
                </tr>
              </thead>
              <tbody>
                {tiers.map((t) => {
                  const a = ve(t, "Active");
                  const i = ve(t, "Inactive");
                  const lost = (a?.churned_balance ?? 0) + (i?.churned_balance ?? 0);
                  return (
                    <tr key={t} className="border-b border-line/60">
                      <td className="td font-medium">{t}</td>
                      <td className="td tnum text-right">{a ? pct(a.churn_rate, 1) : "—"} <span className="text-[11px] text-muted">({a ? int(a.customers) : 0})</span></td>
                      <td className={`td tnum text-right ${i && i.churn_rate > overall * 1.25 ? "text-churn" : ""}`}>{i ? pct(i.churn_rate, 1) : "—"} <span className="text-[11px] text-muted">({i ? int(i.customers) : 0})</span></td>
                      <td className="td tnum text-right text-warn">{lost ? money(lost) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="mt-4" title="Top risk segments" subtitle="All two-attribute combinations of geography, age band, activity, products and gender, from GROUP BY CUBE, filtered to 150+ customers and ranked by churn rate.">
        <div className="scroll overflow-x-auto">
          <table className="w-full min-w-[620px]">
            <thead>
              <tr className="border-b border-line">
                <th className="th">#</th><th className="th">Segment</th><th className="th text-right">Customers</th><th className="th text-right">Churn rate</th><th className="th text-right">Lift</th><th className="th text-right">Balances held</th><th className="th w-40" />
              </tr>
            </thead>
            <tbody>
              {segments.topRisk.map((s, i) => (
                <tr key={s.segment} className="border-b border-line/60">
                  <td className="td text-muted">{i + 1}</td>
                  <td className="td font-medium">{s.segment}</td>
                  <td className="td tnum text-right">{int(s.customers)}</td>
                  <td className="td tnum text-right font-semibold text-churn">{pct(s.churn_rate, 1)}</td>
                  <td className="td tnum text-right">{s.lift.toFixed(2)}×</td>
                  <td className="td tnum text-right text-muted">{money(s.total_balance)}</td>
                  <td className="td">
                    <div className="h-1.5 overflow-hidden rounded-full bg-panel2"><div className="h-full rounded-full bg-churn" style={{ width: `${s.churn_rate * 100}%` }} /></div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details className="group mt-4">
          <summary className="cursor-pointer text-xs font-medium text-brand-soft hover:underline">Show the SQL behind this table</summary>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-bg p-4 font-mono text-[12px] leading-relaxed text-[#c5d0e6]">{cubeSql.trim()}</pre>
        </details>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {["Gender", "Tenure", "Balance tier", "Credit band"].map((d) => (
          <Card key={d} title={`Churn by ${d.toLowerCase()}`} subtitle={d === "Balance tier" ? "Customers with balances churn more than zero-balance accounts: the money that leaves is real." : d === "Credit band" ? "Credit score barely moves churn, so it was dropped during feature selection." : d === "Tenure" ? "Tenure is flat: long-standing customers leave as often as new ones." : undefined}>
            <DriverBars data={driver(d)} overall={overall} height={190} />
          </Card>
        ))}
      </div>
    </>
  );
}
