import clsx from "clsx";

export function PageHeader({ eyebrow, title, children, right }: { eyebrow?: string; title: string; children?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-3xl">
        {eyebrow && <div className="eyebrow mb-1.5 text-brand-soft">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{title}</h1>
        {children && <p className="mt-2 text-sm leading-relaxed text-muted">{children}</p>}
      </div>
      {right}
    </div>
  );
}

export function Card({ title, subtitle, children, className, right }: { title?: string; subtitle?: React.ReactNode; children: React.ReactNode; className?: string; right?: React.ReactNode }) {
  return (
    <section className={clsx("card card-pad min-w-0", className)}>
      {(title || right) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-muted">{subtitle}</p>}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, tone = "default", hint }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "default" | "churn" | "stay" | "brand" | "warn"; hint?: string }) {
  const color = { default: "text-ink", churn: "text-churn", stay: "text-stay", brand: "text-brand-soft", warn: "text-warn" }[tone];
  return (
    <div className="card card-pad" title={hint}>
      <div className="eyebrow">{label}</div>
      <div className={clsx("tnum mt-2 text-2xl font-semibold tracking-tight sm:text-[28px]", color)}>{value}</div>
      {sub && <div className="mt-1 text-xs leading-relaxed text-muted">{sub}</div>}
    </div>
  );
}

export function RiskBadge({ risk }: { risk: "High" | "Medium" | "Low" }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold",
        risk === "High" && "bg-churn/15 text-churn",
        risk === "Medium" && "bg-warn/15 text-warn",
        risk === "Low" && "bg-stay/15 text-stay",
      )}
    >
      {risk}
    </span>
  );
}

export function ProbBar({ p, threshold }: { p: number; threshold?: number }) {
  const color = p >= 0.6 ? "bg-churn" : threshold !== undefined && p >= threshold ? "bg-warn" : "bg-stay";
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-1.5 w-20 overflow-hidden rounded-full bg-panel2">
        <div className={clsx("h-full rounded-full", color)} style={{ width: `${Math.round(p * 100)}%` }} />
      </div>
      <span className="tnum w-10 text-right text-xs">{(p * 100).toFixed(0)}%</span>
    </div>
  );
}
