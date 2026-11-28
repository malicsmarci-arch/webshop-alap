import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatHuf } from "@/lib/format";

export function Breadcrumbs({ items }: { items: Array<{ label: string; href?: string }> }) {
  return (
    <nav aria-label="Morzsamenü" className="text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="size-3.5 opacity-60" aria-hidden />}
            {it.href ? <Link href={it.href} className="hover:text-ink">{it.label}</Link> : <span aria-current="page" className="text-graphite">{it.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({ eyebrow, title, description, actions, className }: { eyebrow?: ReactNode; title: string; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-4 md:flex-row md:items-end md:justify-between", className)}>
      <div className="max-w-3xl space-y-2">
        {eyebrow && (typeof eyebrow === "string" ? <p className="eyebrow">{eyebrow}</p> : <div>{eyebrow}</div>)}
        <h1 className="text-3xl leading-tight md:text-[2.6rem]">{title}</h1>
        {description && <div className="text-base text-muted md:text-lg">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Ár megjelenítés: bruttó kiemelve, nettó alatta (B2B-nél fordítva). */
export function Price({ net, vatRate = 27, b2b = false, size = "md", suffix }: { net: number; vatRate?: number; b2b?: boolean; size?: "sm" | "md" | "lg"; suffix?: string }) {
  const g = net + Math.round((net * vatRate) / 100);
  const main = b2b ? net : g;
  const sub = b2b ? `bruttó ${formatHuf(g)}` : `nettó ${formatHuf(net)}`;
  return (
    <div className="tabular">
      <div className={cn("font-medium text-ink", size === "lg" ? "text-2xl" : size === "md" ? "text-lg" : "text-base")}>
        {formatHuf(main)}
        {suffix && <span className="ml-1 text-sm font-normal text-muted">{suffix}</span>}
        {b2b && <span className="ml-1 text-xs font-normal text-muted">+ ÁFA</span>}
      </div>
      <div className="text-xs text-muted">{sub}</div>
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "default" | "warning" | "success" }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-line bg-white/80 p-4">
      <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
      <p className={cn("mt-1 text-2xl tabular", tone === "warning" && "text-amber", tone === "success" && "text-moss")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-dashed border-stone bg-white/40 px-6 py-12 text-center">
      <p className="font-display text-xl">{title}</p>
      {description && <p className="mx-auto mt-2 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-white/80", className)}>
      <table className="w-full min-w-[640px] text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-xs [&_th]:font-medium [&_th]:tracking-wide [&_th]:text-muted [&_th]:uppercase [&_thead]:border-b [&_thead]:border-line [&_thead]:bg-paper-2/60 [&_tbody_tr]:border-b [&_tbody_tr]:border-line/70 [&_tbody_tr:last-child]:border-0 [&_tbody_tr:hover]:bg-paper/60">
        {children}
      </table>
    </div>
  );
}

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex flex-wrap gap-x-2 gap-y-3 text-sm" aria-label="Folyamat lépései">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === current ? "step" : undefined}>
          <span className={cn("flex size-7 items-center justify-center rounded-full border text-xs tabular", i < current ? "border-moss bg-moss text-white" : i === current ? "border-ink bg-ink text-paper" : "border-stone text-muted")}>{i + 1}</span>
          <span className={cn(i === current ? "text-ink font-medium" : "text-muted")}>{s}</span>
          {i < steps.length - 1 && <span className="mx-1 hidden h-px w-6 bg-stone sm:block" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}
