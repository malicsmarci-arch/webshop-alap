import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** Lapozó GET-paraméterekkel (a meglévő szűrők megtartásával). */
export function Pagination({ page, pages, total, basePath, params }: { page: number; pages: number; total: number; basePath: string; params: Record<string, string | undefined> }) {
  if (pages <= 1) return <p className="mt-3 text-sm text-muted">{total} találat</p>;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    sp.set("oldal", String(p));
    return `${basePath}?${sp.toString()}`;
  };
  return (
    <nav aria-label="Lapozás" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-muted">{total} találat · {page}. / {pages} oldal</span>
      <span className="flex gap-2">
        {page > 1 ? <Link className={buttonClass("outline", "sm")} href={href(page - 1)}>Előző</Link> : <span className={buttonClass("outline", "sm", "pointer-events-none opacity-40")} aria-disabled>Előző</span>}
        {page < pages ? <Link className={buttonClass("outline", "sm")} href={href(page + 1)}>Következő</Link> : <span className={buttonClass("outline", "sm", "pointer-events-none opacity-40")} aria-disabled>Következő</span>}
      </span>
    </nav>
  );
}

/** Szűrősáv: egyszerű GET űrlap (JavaScript nélkül is működik). */
export function FilterBar({ children, resetHref }: { children: ReactNode; resetHref: string }) {
  return (
    <form method="get" role="search" aria-label="Szűrés" className="flex flex-wrap items-end gap-3 rounded-[var(--radius-lg)] border border-line bg-white/70 p-4">
      {children}
      <div className="flex gap-2">
        <button type="submit" className={buttonClass("primary", "sm")}>Szűrés</button>
        <Link href={resetHref} className={buttonClass("ghost", "sm")}>Törlés</Link>
      </div>
    </form>
  );
}

export function FilterItem({ label, htmlFor, children, className }: { label: string; htmlFor: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-36 flex-1 space-y-1 sm:flex-none", className)}>
      <label htmlFor={htmlFor} className="block text-xs font-medium text-muted">{label}</label>
      {children}
    </div>
  );
}

export function Section({ title, description, actions, children, className }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <div className="mt-1 text-sm text-muted">{description}</div>}
        </div>
        {actions}
      </CardHeader>
      <CardBody>{children}</CardBody>
    </Card>
  );
}

export function KeyValues({ items, className, cols = 2 }: { items: Array<[string, ReactNode]>; className?: string; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3 text-sm [overflow-wrap:anywhere]", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-2 lg:grid-cols-3", className)}>
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs font-medium tracking-wide text-muted uppercase">{k}</dt>
          <dd className="mt-0.5 text-ink">{v ?? "–"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SubNav({ items, current }: { items: Array<{ href: string; label: string; key: string }>; current: string }) {
  return (
    <nav aria-label="Alrészek" className="flex flex-wrap gap-1 border-b border-line">
      {items.map((it) => (
        <Link key={it.key} href={it.href} aria-current={it.key === current ? "page" : undefined} className={cn("-mb-px border-b-2 px-3 py-2 text-sm transition-colors", it.key === current ? "border-ink font-medium text-ink" : "border-transparent text-muted hover:text-ink")}>
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

/** Formázott JSON (auditnapló, szolgáltatói beállítások). */
export function JsonBlock({ value }: { value: unknown }) {
  return <pre className="max-h-80 overflow-auto rounded-[var(--radius-md)] bg-paper-2 p-3 text-xs leading-relaxed text-graphite">{value === null || value === undefined ? "–" : JSON.stringify(value, null, 2)}</pre>;
}

export function toDateInput(d: Date | null | undefined): string {
  if (!d) return "";
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return z.toISOString().slice(0, 10);
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export function sp(params: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const v = params[key];
  return Array.isArray(v) ? v[0] : v || undefined;
}
