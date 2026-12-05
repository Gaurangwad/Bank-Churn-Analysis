"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart,
  ReferenceDot, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis, ErrorBar,
} from "recharts";

const C = { brand: "#6d8cff", soft: "#9db2ff", churn: "#f2617a", stay: "#34d399", warn: "#f5b544", grid: "#1e2738", muted: "#8b97ab", line: "#2a3550" };
const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;

function Tip({ active, payload, label, render }: { active?: boolean; payload?: { payload: Record<string, number | string> }[]; label?: string | number; render: (p: Record<string, number | string>, label?: string | number) => React.ReactNode }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-lg border border-line bg-panel2 px-3 py-2 text-xs shadow-xl">{render(payload[0].payload, label)}</div>;
}

const axis = { stroke: C.line, tickLine: false, axisLine: false } as const;

/** Churn rate by segment, coloured against the portfolio average. */
export function DriverBars({ data, overall, height = 200 }: { data: { segment: string; churn_rate: number; customers: number; churned: number }[]; overall: number; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 48, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="segment" {...axis} interval={0} tick={{ fontSize: 11 }} />
        <YAxis {...axis} tickFormatter={(v) => pct(v)} domain={[0, Math.min(1, Math.ceil((Math.max(...data.map((d) => d.churn_rate)) + 0.02) * 10) / 10)]} tickCount={6} allowDecimals />
        <ReferenceLine y={overall} stroke={C.muted} strokeDasharray="4 4" label={{ value: `avg ${pct(overall, 0)}`, position: "right", fill: C.muted, fontSize: 10 }} />
        <Tooltip cursor={{ fill: "rgba(109,140,255,0.06)" }} content={<Tip render={(p) => (<><div className="font-semibold">{p.segment}</div><div className="text-churn">{pct(Number(p.churn_rate), 1)} churn</div><div className="text-muted">{Number(p.churned).toLocaleString()} of {Number(p.customers).toLocaleString()} customers</div></>)} />} />
        <Bar dataKey="churn_rate" radius={[5, 5, 0, 0]} maxBarSize={46}>
          {data.map((d) => <Cell key={d.segment} fill={d.churn_rate > overall * 1.25 ? C.churn : d.churn_rate < overall * 0.8 ? C.stay : C.brand} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Distribution of out-of-sample churn probabilities, split by actual outcome. */
export function RiskHistogram({ data, threshold }: { data: { bin: string; stayed: number; churned: number; lo: number }[]; threshold: number }) {
  // Share of each class falling in each score bin, so both distributions are
  // readable despite 4× more stayers than churners.
  const ts = data.reduce((s, d) => s + d.stayed, 0);
  const tc = data.reduce((s, d) => s + d.churned, 0);
  const pts = data.map((d) => ({ ...d, stayedPct: d.stayed / ts, churnedPct: d.churned / tc }));
  return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart data={pts} margin={{ top: 22, right: 8, left: -14, bottom: 0 }} barGap={1}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="bin" {...axis} tick={{ fontSize: 10 }} />
        <YAxis {...axis} tickFormatter={(v) => pct(v)} />
        <Tooltip cursor={{ fill: "rgba(109,140,255,0.06)" }} content={<Tip render={(p) => (<><div className="font-semibold">Predicted {p.bin}</div><div className="text-stay">{pct(Number(p.stayedPct), 1)} of stayers ({Number(p.stayed).toLocaleString()})</div><div className="text-churn">{pct(Number(p.churnedPct), 1)} of churners ({Number(p.churned).toLocaleString()})</div></>)} />} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: C.muted }} />
        <Bar dataKey="stayedPct" name="Customers who stayed" fill={C.stay} fillOpacity={0.85} radius={[3, 3, 0, 0]} />
        <Bar dataKey="churnedPct" name="Customers who churned" fill={C.churn} radius={[3, 3, 0, 0]} />
        <ReferenceLine x={data.find((d) => d.lo >= threshold)?.bin} stroke={C.warn} strokeDasharray="4 4" label={{ value: `threshold ${threshold}`, fill: C.warn, fontSize: 10, position: "top" }} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RocChart({ data, auc }: { data: { fpr: number; tpr: number }[]; auc: number }) {
  const pts = [...data].sort((a, b) => a.fpr - b.fpr || a.tpr - b.tpr).map((p) => ({ ...p, chance: p.fpr }));
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={pts} margin={{ top: 8, right: 12, left: -12, bottom: 12 }}>
        <defs>
          <linearGradient id="roc" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.brand} stopOpacity={0.35} /><stop offset="100%" stopColor={C.brand} stopOpacity={0.02} /></linearGradient>
        </defs>
        <CartesianGrid />
        <XAxis dataKey="fpr" type="number" domain={[0, 1]} {...axis} tickFormatter={(v) => pct(v)} label={{ value: "False positive rate", position: "insideBottom", offset: -6, fill: C.muted, fontSize: 11 }} />
        <YAxis dataKey="tpr" type="number" domain={[0, 1]} {...axis} tickFormatter={(v) => pct(v)} />
        <Tooltip content={<Tip render={(p) => (<><div>TPR {pct(Number(p.tpr), 1)}</div><div className="text-muted">FPR {pct(Number(p.fpr), 1)}</div></>)} />} />
        <Area type="monotone" dataKey="tpr" stroke={C.brand} strokeWidth={2} fill="url(#roc)" name={`KNN (AUC ${auc.toFixed(3)})`} />
        <Line type="linear" dataKey="chance" stroke={C.muted} strokeDasharray="4 4" dot={false} name="Chance" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function PrChart({ data, base }: { data: { recall: number; precision: number }[]; base: number }) {
  const pts = [...data].sort((a, b) => a.recall - b.recall);
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={pts} margin={{ top: 8, right: 12, left: -12, bottom: 12 }}>
        <defs>
          <linearGradient id="pr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.churn} stopOpacity={0.3} /><stop offset="100%" stopColor={C.churn} stopOpacity={0.02} /></linearGradient>
        </defs>
        <CartesianGrid />
        <XAxis dataKey="recall" type="number" domain={[0, 1]} {...axis} tickFormatter={(v) => pct(v)} label={{ value: "Recall (churners caught)", position: "insideBottom", offset: -6, fill: C.muted, fontSize: 11 }} />
        <YAxis type="number" domain={[0, 1]} {...axis} tickFormatter={(v) => pct(v)} />
        <ReferenceLine y={base} stroke={C.muted} strokeDasharray="4 4" label={{ value: `base rate ${pct(base, 1)}`, fill: C.muted, fontSize: 10, position: "insideBottomRight" }} />
        <Tooltip content={<Tip render={(p) => (<><div>Precision {pct(Number(p.precision), 1)}</div><div className="text-muted">Recall {pct(Number(p.recall), 1)}</div></>)} />} />
        <Area type="monotone" dataKey="precision" stroke={C.churn} strokeWidth={2} fill="url(#pr)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Cross-validated ROC-AUC across k, for both neighbour weightings. */
export function CvChart({ data, k, auc }: { data: { k: number; uniform: number; distance: number }[]; k: number; auc: number }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 12, right: 16, left: -6, bottom: 12 }}>
        <CartesianGrid />
        <XAxis dataKey="k" {...axis} label={{ value: "k (neighbours)", position: "insideBottom", offset: -6, fill: C.muted, fontSize: 11 }} />
        <YAxis {...axis} domain={[Math.floor(Math.min(...data.map((d) => Math.min(d.uniform, d.distance))) * 50) / 50, Math.ceil(Math.max(...data.map((d) => d.distance)) * 50) / 50]} tickCount={6} tickFormatter={(v) => v.toFixed(2)} />
        <Tooltip content={<Tip render={(p) => (<><div className="font-semibold">k = {p.k}</div><div style={{ color: C.brand }}>distance-weighted {Number(p.distance).toFixed(4)}</div><div style={{ color: C.warn }}>uniform {Number(p.uniform).toFixed(4)}</div></>)} />} />
        <Legend iconType="plainline" wrapperStyle={{ fontSize: 11, color: C.muted }} verticalAlign="top" height={24} />
        <Line type="monotone" dataKey="distance" name="Distance-weighted" stroke={C.brand} strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="uniform" name="Uniform" stroke={C.warn} strokeWidth={1.5} dot={false} strokeDasharray="5 3" />
        <ReferenceLine x={k} stroke={C.stay} strokeDasharray="3 3" />
        <ReferenceDot x={k} y={auc} r={5} fill={C.stay} stroke="#0a0e17" strokeWidth={2} label={{ value: `k=${k}`, position: "top", fill: C.stay, fontSize: 11 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function GainsChart({ data }: { data: { population: number; captured: number }[] }) {
  const pts = [{ population: 0, captured: 0, random: 0 }, ...data.map((d) => ({ ...d, random: d.population }))];
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={pts} margin={{ top: 8, right: 12, left: -12, bottom: 12 }}>
        <defs>
          <linearGradient id="gain" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.stay} stopOpacity={0.3} /><stop offset="100%" stopColor={C.stay} stopOpacity={0.02} /></linearGradient>
        </defs>
        <CartesianGrid />
        <XAxis dataKey="population" type="number" domain={[0, 1]} {...axis} tickFormatter={(v) => pct(v)} label={{ value: "Customers contacted (riskiest first)", position: "insideBottom", offset: -6, fill: C.muted, fontSize: 11 }} />
        <YAxis domain={[0, 1]} {...axis} tickFormatter={(v) => pct(v)} />
        <Tooltip content={<Tip render={(p) => (<><div>Contact top {pct(Number(p.population))}</div><div className="text-stay">reach {pct(Number(p.captured), 1)} of churners</div><div className="text-muted">random: {pct(Number(p.random))}</div></>)} />} />
        <Area type="monotone" dataKey="captured" stroke={C.stay} strokeWidth={2} fill="url(#gain)" name="KNN model" />
        <Line type="linear" dataKey="random" stroke={C.muted} strokeDasharray="4 4" dot={false} name="Random" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function LiftChart({ data }: { data: { decile: number; rate: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="decile" {...axis} tickFormatter={(v) => `D${v}`} label={{ value: "Risk decile (1 = riskiest 10%)", position: "insideBottom", offset: -6, fill: C.muted, fontSize: 11 }} />
        <YAxis {...axis} tickFormatter={(v) => `${v.toFixed(1)}×`} />
        <ReferenceLine y={1} stroke={C.muted} strokeDasharray="4 4" />
        <Tooltip cursor={{ fill: "rgba(109,140,255,0.06)" }} content={<Tip render={(p) => (<><div className="font-semibold">Decile {p.decile}</div><div>{Number(p.rate).toFixed(2)}× the average churn rate</div></>)} />} />
        <Bar dataKey="rate" radius={[5, 5, 0, 0]}>
          {data.map((d) => <Cell key={d.decile} fill={d.rate >= 1.5 ? C.churn : d.rate >= 1 ? C.warn : C.brand} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CalibrationChart({ data }: { data: { predicted: number; observed: number; n: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 12 }}>
        <CartesianGrid />
        <XAxis dataKey="predicted" type="number" domain={[0, 1]} {...axis} tickFormatter={(v) => pct(v)} label={{ value: "Mean predicted probability", position: "insideBottom", offset: -6, fill: C.muted, fontSize: 11 }} />
        <YAxis type="number" domain={[0, 1]} {...axis} tickFormatter={(v) => pct(v)} />
        <Tooltip content={<Tip render={(p) => (<><div>Predicted {pct(Number(p.predicted), 1)}</div><div className="text-churn">Observed {pct(Number(p.observed), 1)}</div><div className="text-muted">{Number(p.n)} customers</div></>)} />} />
        <Line data={[{ predicted: 0, observed: 0 }, { predicted: 1, observed: 1 }]} dataKey="observed" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
        <Line dataKey="observed" stroke={C.churn} strokeWidth={2} dot={{ r: 4, fill: C.churn, stroke: "#0a0e17" }} />
        <Scatter dataKey="observed" fill={C.churn} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function ImportanceChart({ data }: { data: { label: string; drop: number; std: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(220, data.length * 30)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 24, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" {...axis} tickFormatter={(v) => v.toFixed(2)} />
        <YAxis type="category" dataKey="label" {...axis} width={150} tick={{ fontSize: 11 }} />
        <Tooltip cursor={{ fill: "rgba(109,140,255,0.06)" }} content={<Tip render={(p) => (<><div className="font-semibold">{p.label}</div><div>ROC-AUC drop when shuffled: {Number(p.drop).toFixed(4)}</div><div className="text-muted">± {Number(p.std).toFixed(4)}</div></>)} />} />
        <Bar dataKey="drop" fill={C.brand} radius={[0, 4, 4, 0]} maxBarSize={18}>
          <ErrorBar dataKey="std" width={4} stroke={C.soft} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
