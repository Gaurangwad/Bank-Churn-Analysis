import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import Link from "next/link";
import { Code2 } from "lucide-react";
import { Nav } from "@/components/Nav";
import { metrics } from "@/lib/data";

export const metadata: Metadata = {
  title: { default: "Bank Churn Intelligence — KNN churn model & analytics", template: "%s · Bank Churn Intelligence" },
  description:
    "Customer churn prediction for a 10,000-customer retail bank: SQL feature engineering in DuckDB, a cross-validated KNN model (ROC-AUC 0.84 on held-out data) and an interactive Next.js analytics dashboard.",
};
export const viewport: Viewport = { themeColor: "#0a0e17", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const m = metrics;
  return (
    <html lang="en">
      <body>
        <div className="mx-auto flex min-h-dvh max-w-[1440px]">
          <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line px-4 py-6 lg:flex">
            <Brand />
            <div className="mt-8"><Nav /></div>
            <div className="mt-auto space-y-2 rounded-xl border border-line bg-panel p-3 text-xs text-muted">
              <div className="flex justify-between"><span>Model</span><span className="text-ink">KNN · k={m.model.k}</span></div>
              <div className="flex justify-between"><span>Test ROC-AUC</span><span className="tnum text-ink">{m.test.rocAuc.toFixed(3)}</span></div>
              <div className="flex justify-between"><span>Customers</span><span className="tnum text-ink">{m.dataset.rows.toLocaleString()}</span></div>
            </div>
            <a href="https://github.com/Gaurangwad/Bank-Churn-Analysis" target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center gap-2 px-1 text-xs text-muted hover:text-ink">
              <Code2 className="h-3.5 w-3.5" /> Source on GitHub
            </a>
          </aside>
          <div className="min-w-0 flex-1">
            <header className="sticky top-0 z-20 border-b border-line bg-bg/90 px-4 pb-2 pt-4 backdrop-blur lg:hidden">
              <Brand />
              <div className="mt-3"><Nav /></div>
            </header>
            <main className="px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-brand to-churn text-sm font-bold text-white">C</span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold">Churn Intelligence</span>
        <span className="block text-[11px] text-muted">Retail banking · KNN</span>
      </span>
    </Link>
  );
}
