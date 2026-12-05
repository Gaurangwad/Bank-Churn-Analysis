"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Activity, Layers, Users, Sparkles, BookOpen } from "lucide-react";
import clsx from "clsx";

const LINKS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/model", label: "Model performance", icon: Activity },
  { href: "/segments", label: "Segments", icon: Layers },
  { href: "/customers", label: "Risk register", icon: Users },
  { href: "/predict", label: "Predict", icon: Sparkles },
  { href: "/methodology", label: "Methodology", icon: BookOpen },
];

export function Nav() {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      {/* Desktop sidebar */}
      <nav className="hidden flex-col gap-1 lg:flex">
        {LINKS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={clsx(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition",
              active(href) ? "bg-brand/15 font-semibold text-ink" : "text-muted hover:bg-panel2 hover:text-ink",
            )}
          >
            <Icon className={clsx("h-4 w-4", active(href) ? "text-brand-soft" : "")} strokeWidth={2} />
            {label}
          </Link>
        ))}
      </nav>
      {/* Mobile tabs */}
      <nav className="scroll -mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:hidden">
        {LINKS.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            className={clsx(
              "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium",
              active(href) ? "bg-brand/20 text-ink" : "text-muted",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
