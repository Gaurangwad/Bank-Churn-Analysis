"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, ArrowDownRight, ArrowUpRight } from "lucide-react";
import clsx from "clsx";

interface Input {
  geography: "France" | "Germany" | "Spain";
  gender: "Male" | "Female";
  age: number;
  creditScore: number;
  tenure: number;
  balance: number;
  numProducts: number;
  hasCrCard: boolean;
  isActive: boolean;
  estimatedSalary: number;
}
interface Result {
  probability: number;
  predictedChurn: boolean;
  risk: "High" | "Medium" | "Low";
  k: number;
  neighbours: { id: number; distance: number; churned: boolean }[];
  neighbourChurnRate: number;
  scenarios: { label: string; probability: number }[];
  error?: string;
}

const PRESETS: { label: string; v: Input }[] = [
  { label: "Loyal young saver", v: { geography: "France", gender: "Male", age: 31, creditScore: 720, tenure: 6, balance: 0, numProducts: 2, hasCrCard: true, isActive: true, estimatedSalary: 85000 } },
  { label: "Disengaged 50s, Germany", v: { geography: "Germany", gender: "Female", age: 54, creditScore: 640, tenure: 3, balance: 128000, numProducts: 1, hasCrCard: true, isActive: false, estimatedSalary: 98000 } },
  { label: "Over-sold (3 products)", v: { geography: "Spain", gender: "Male", age: 44, creditScore: 610, tenure: 5, balance: 96000, numProducts: 3, hasCrCard: false, isActive: true, estimatedSalary: 70000 } },
];

export function PredictForm({ threshold }: { threshold: number }) {
  const [v, setV] = useState<Input>(PRESETS[1].v);
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch("/api/predict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customer: v, whatIf: true }) });
        setRes(await r.json());
      } catch {
        setRes((p) => (p ? { ...p, error: "Network error. Try again." } : null));
      } finally {
        setBusy(false);
      }
    }, 220);
  }, [v]);

  const set = <K extends keyof Input>(k: K, val: Input[K]) => setV((s) => ({ ...s, [k]: val }));
  const p = res?.probability ?? 0;
  const color = p >= 0.6 ? "text-churn" : p >= threshold ? "text-warn" : "text-stay";

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <section className="card card-pad lg:col-span-2">
        <div className="mb-4 flex flex-wrap gap-2">
          {PRESETS.map((pr) => (
            <button key={pr.label} onClick={() => setV(pr.v)} className={clsx("rounded-full border px-3 py-1 text-xs transition", JSON.stringify(v) === JSON.stringify(pr.v) ? "border-brand bg-brand/15 text-ink" : "border-line text-muted hover:text-ink")}>
              {pr.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Country">
            <select className="input" value={v.geography} onChange={(e) => set("geography", e.target.value as Input["geography"])}>
              <option>France</option><option>Germany</option><option>Spain</option>
            </select>
          </Field>
          <Field label="Gender">
            <select className="input" value={v.gender} onChange={(e) => set("gender", e.target.value as Input["gender"])}>
              <option>Female</option><option>Male</option>
            </select>
          </Field>
        </div>
        <Slider label="Age" value={v.age} min={18} max={92} onChange={(x) => set("age", x)} />
        <Slider label="Products held" value={v.numProducts} min={1} max={4} onChange={(x) => set("numProducts", x)} />
        <Slider label="Balance" value={v.balance} min={0} max={250000} step={1000} fmt={(x) => `€${x.toLocaleString()}`} onChange={(x) => set("balance", x)} />
        <Slider label="Estimated salary" value={v.estimatedSalary} min={0} max={200000} step={1000} fmt={(x) => `€${x.toLocaleString()}`} onChange={(x) => set("estimatedSalary", x)} />
        <Slider label="Credit score" value={v.creditScore} min={350} max={850} onChange={(x) => set("creditScore", x)} />
        <Slider label="Tenure (years)" value={v.tenure} min={0} max={10} onChange={(x) => set("tenure", x)} />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Toggle label="Active member" on={v.isActive} onChange={(x) => set("isActive", x)} />
          <Toggle label="Has credit card" on={v.hasCrCard} onChange={(x) => set("hasCrCard", x)} />
        </div>
      </section>

      <section className="space-y-4 lg:col-span-3">
        <div className="card card-pad">
          <div className="flex items-start justify-between">
            <div>
              <div className="eyebrow">Churn probability</div>
              <div className={clsx("tnum mt-1 text-5xl font-semibold tracking-tight", color)}>{res ? `${(p * 100).toFixed(1)}%` : "—"}</div>
              {res && !res.error && (
                <div className="mt-2 text-sm text-muted">
                  <b className={color}>{res.risk} risk</b> · {res.predictedChurn ? "flag for retention outreach" : "no action needed"} (threshold {(threshold * 100).toFixed(0)}%)
                </div>
              )}
              {res?.error && <div className="mt-2 text-sm text-churn">{res.error}</div>}
            </div>
            {busy && <Loader2 className="h-5 w-5 animate-spin text-muted" />}
          </div>
          <div className="relative mt-5 h-2.5 rounded-full bg-gradient-to-r from-stay via-warn to-churn">
            <div className="absolute -top-1 h-4.5 w-1 -translate-x-1/2 rounded bg-white shadow" style={{ left: `${p * 100}%`, height: 18 }} />
            <div className="absolute -top-1 h-[18px] w-px bg-white/40" style={{ left: `${threshold * 100}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] text-faint"><span>0%</span><span>decision threshold</span><span>100%</span></div>
        </div>

        {res && !res.error && res.scenarios.length > 0 && (
          <div className="card card-pad">
            <h2 className="text-sm font-semibold">Retention what-ifs</h2>
            <p className="mt-0.5 text-xs text-muted">The same customer re-scored with one attribute changed.</p>
            <ul className="mt-3 divide-y divide-line">
              {res.scenarios.map((s) => {
                const delta = s.probability - p;
                return (
                  <li key={s.label} className="flex items-center justify-between py-2.5 text-sm">
                    <span>{s.label}</span>
                    <span className="tnum flex shrink-0 items-center gap-3">
                      <span className="text-muted">{(s.probability * 100).toFixed(1)}%</span>
                      <span className={clsx("flex w-24 items-center justify-end gap-0.5 whitespace-nowrap font-semibold", delta < -0.005 ? "text-stay" : delta > 0.005 ? "text-churn" : "text-muted")}>
                        {delta < -0.005 ? <ArrowDownRight className="h-3.5 w-3.5" /> : delta > 0.005 ? <ArrowUpRight className="h-3.5 w-3.5" /> : null}
                        {delta > 0 ? "+" : ""}{(delta * 100).toFixed(1)} pts
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {res && !res.error && (
          <div className="card card-pad">
            <h2 className="text-sm font-semibold">Nearest training customers</h2>
            <p className="mt-0.5 text-xs text-muted">{(res.neighbourChurnRate * 100).toFixed(0)}% of the {res.k} most similar customers churned. Closest 10 shown, with closer ones weighted more.</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {res.neighbours.map((n) => (
                <Link key={n.id} href={`/customers/${n.id}`} className={clsx("rounded-lg border px-3 py-2 text-xs transition hover:border-brand", n.churned ? "border-churn/30 bg-churn/5" : "border-stay/25 bg-stay/5")}>
                  <div className="font-mono text-[11px] text-muted">#{n.id}</div>
                  <div className={clsx("font-semibold", n.churned ? "text-churn" : "text-stay")}>{n.churned ? "Churned" : "Stayed"}</div>
                  <div className="tnum text-[10px] text-faint">d = {n.distance.toFixed(2)}</div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted">{label}</span>
      {children}
    </label>
  );
}

function Slider({ label, value, min, max, step = 1, fmt, onChange }: { label: string; value: number; min: number; max: number; step?: number; fmt?: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <label className="mt-4 block">
      <span className="flex justify-between text-xs"><span className="text-muted">{label}</span><span className="tnum font-medium">{fmt ? fmt(value) : value}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-2 w-full accent-[#6d8cff]" />
    </label>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className={clsx("flex items-center justify-between rounded-lg border px-3 py-2 text-sm transition", on ? "border-brand/60 bg-brand/10" : "border-line")}>
      {label}
      <span className={clsx("relative h-4 w-7 rounded-full transition", on ? "bg-brand" : "bg-panel2")}>
        <span className={clsx("absolute top-0.5 h-3 w-3 rounded-full bg-white transition", on ? "left-3.5" : "left-0.5")} />
      </span>
    </button>
  );
}
