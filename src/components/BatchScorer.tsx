"use client";

import { useRef, useState } from "react";
import { Upload, Download, FileSpreadsheet, Loader2 } from "lucide-react";

type Row = Record<string, string>;
interface Scored { row: number; probability?: number; risk?: string; predictedChurn?: boolean; error?: string }

const ALIASES: Record<string, string[]> = {
  creditScore: ["creditscore", "credit_score"],
  geography: ["geography", "country"],
  gender: ["gender", "sex"],
  age: ["age"],
  tenure: ["tenure"],
  balance: ["balance"],
  numProducts: ["numofproducts", "num_products", "products"],
  hasCrCard: ["hascrcard", "has_cr_card", "creditcard"],
  isActive: ["isactivemember", "is_active", "active"],
  estimatedSalary: ["estimatedsalary", "est_salary", "salary"],
  label: ["exited", "churn", "churned"],
};
const TEMPLATE = `CustomerId,CreditScore,Geography,Gender,Age,Tenure,Balance,NumOfProducts,HasCrCard,IsActiveMember,EstimatedSalary
10000001,640,Germany,Female,54,3,128000,1,1,0,98000
10000002,720,France,Male,31,6,0,2,1,1,85000
10000003,610,Spain,Male,44,5,96000,3,0,1,70000
`;

/** Minimal RFC-4180 CSV parser (quoted fields, escaped quotes). */
function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let f = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { f += '"'; i++; }
      else if (ch === '"') q = false;
      else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { cur.push(f); f = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      cur.push(f); f = "";
      if (cur.some((c) => c.trim())) rows.push(cur);
      cur = [];
    } else f += ch;
  }
  cur.push(f);
  if (cur.some((c) => c.trim())) rows.push(cur);
  const [head, ...body] = rows;
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase().replace(/[\s-]/g, ""));
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

const pick = (r: Row, field: string) => ALIASES[field].map((a) => r[a]).find((v) => v !== undefined && v !== "");
const truthy = (v?: string) => ["1", "true", "yes", "y"].includes((v ?? "").toLowerCase());

function auc(y: number[], p: number[]) {
  const pos = p.filter((_, i) => y[i] === 1);
  const neg = p.filter((_, i) => y[i] === 0);
  if (!pos.length || !neg.length) return null;
  let s = 0;
  for (const a of pos) for (const b of neg) s += a > b ? 1 : a === b ? 0.5 : 0;
  return s / (pos.length * neg.length);
}

export function BatchScorer() {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [scored, setScored] = useState<Scored[]>([]);
  const [labels, setLabels] = useState<number[] | null>(null);

  async function onFile(file: File) {
    setError(null);
    setName(file.name);
    setScored([]);
    if (file.size > 3_000_000) return setError("Please upload a CSV under 3 MB (about 30,000 rows).");
    const parsed = parseCsv(await file.text());
    if (!parsed.length) return setError("That file has no data rows.");
    if (parsed.length > 5000) return setError("Up to 5,000 customers per upload.");
    const customers = parsed.map((r) => ({
      creditScore: Number(pick(r, "creditScore")),
      geography: pick(r, "geography"),
      gender: pick(r, "gender"),
      age: Number(pick(r, "age")),
      tenure: Number(pick(r, "tenure")),
      balance: Number(pick(r, "balance") ?? 0),
      numProducts: Number(pick(r, "numProducts")),
      hasCrCard: truthy(pick(r, "hasCrCard")),
      isActive: truthy(pick(r, "isActive")),
      estimatedSalary: Number(pick(r, "estimatedSalary")),
    }));
    const lab = parsed.every((r) => pick(r, "label") !== undefined) ? parsed.map((r) => (truthy(pick(r, "label")) ? 1 : 0)) : null;
    setBusy(true);
    try {
      const res = await fetch("/api/predict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customers }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Scoring failed.");
      setRows(parsed);
      setScored(d.results);
      setLabels(lab);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function download(text: string, file: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportScored() {
    const keys = Object.keys(rows[0] ?? {});
    const lines = [[...keys, "churn_probability", "risk_band", "predicted_churn", "error"].join(",")];
    scored.forEach((s, i) => {
      const r = rows[i];
      lines.push([...keys.map((k) => `"${(r[k] ?? "").replace(/"/g, '""')}"`), s.probability ?? "", s.risk ?? "", s.predictedChurn ? 1 : 0, s.error ? `"${s.error}"` : ""].join(","));
    });
    download(lines.join("\n"), (name ?? "customers").replace(/\.csv$/i, "") + "_scored.csv");
  }

  const ok = scored.filter((s) => s.probability !== undefined);
  const failed = scored.length - ok.length;
  const high = ok.filter((s) => s.risk === "High").length;
  const flagged = ok.filter((s) => s.predictedChurn).length;
  const liveAuc = labels && ok.length === scored.length ? auc(labels, ok.map((s) => s.probability!)) : null;
  const top = scored.map((s, i) => ({ ...s, i })).filter((s) => s.probability !== undefined).sort((a, b) => b.probability! - a.probability!).slice(0, 8);

  return (
    <section className="card card-pad mt-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold">Batch scoring</h2>
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
            Upload a CSV in the standard bank-churn schema (up to 5,000 rows) to score every customer and download the results. Include an{" "}
            <code className="font-mono">Exited</code> column to measure ROC-AUC on your own data.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button onClick={() => download(TEMPLATE, "churn_template.csv")} className="btn-ghost text-xs"><FileSpreadsheet className="h-4 w-4" /> Template</button>
          <button onClick={() => input.current?.click()} className="btn-primary text-xs" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload CSV
          </button>
          <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </div>
      </div>

      {error && <p className="mt-3 rounded-lg border border-churn/30 bg-churn/10 px-3 py-2 text-xs text-churn">{error}</p>}

      {scored.length > 0 && (
        <div className="mt-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Mini k="Scored" v={`${ok.length.toLocaleString()}${failed ? ` (${failed} invalid)` : ""}`} />
            <Mini k="Flagged for retention" v={`${flagged.toLocaleString()} (${((flagged / Math.max(1, ok.length)) * 100).toFixed(0)}%)`} />
            <Mini k="High risk" v={high.toLocaleString()} />
            <Mini k="ROC-AUC on your labels" v={liveAuc !== null ? liveAuc.toFixed(3) : "no labels"} />
          </div>
          <div className="mt-4 flex items-center justify-between">
            <div className="text-xs text-muted">Riskiest customers in {name}</div>
            <button onClick={exportScored} className="btn-ghost text-xs"><Download className="h-4 w-4" /> Download scored CSV</button>
          </div>
          <div className="scroll mt-2 overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead><tr className="border-b border-line"><th className="th">Row</th><th className="th">Country</th><th className="th text-right">Age</th><th className="th text-right">Products</th><th className="th text-right">Probability</th><th className="th">Band</th></tr></thead>
              <tbody>
                {top.map((s) => (
                  <tr key={s.row} className="border-b border-line/60">
                    <td className="td font-mono text-xs text-muted">{s.row}</td>
                    <td className="td">{pick(rows[s.i], "geography")}</td>
                    <td className="td tnum text-right">{pick(rows[s.i], "age")}</td>
                    <td className="td tnum text-right">{pick(rows[s.i], "numProducts")}</td>
                    <td className="td tnum text-right font-semibold">{((s.probability ?? 0) * 100).toFixed(1)}%</td>
                    <td className="td text-xs">{s.risk}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function Mini({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg border border-line bg-panel2/60 px-3 py-2.5">
      <div className="text-[10px] uppercase tracking-wider text-muted">{k}</div>
      <div className="tnum mt-0.5 text-sm font-semibold">{v}</div>
    </div>
  );
}
