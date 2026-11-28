import Link from "next/link";
import { cn } from "@/lib/cn";

/** Modulon belüli fülsor (szerverkomponens). */
export function SubNav({ items, current, label }: { items: Array<{ href: string; label: string }>; current: string; label: string }) {
  return (
    <nav aria-label={label} className="no-print -mx-1 overflow-x-auto">
      <ul className="flex min-w-max gap-1 border-b border-line px-1">
        {items.map((it) => {
          const active = it.href === current;
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={active ? "page" : undefined} className={cn("-mb-px inline-block border-b-2 px-3 py-2.5 text-sm transition-colors", active ? "border-oak-dark font-medium text-ink" : "border-transparent text-muted hover:text-ink")}>
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Szűrősáv GET űrlap (szerveroldali szűrés, JS nélkül is működik). */
export function FilterBar({ children, action }: { children: React.ReactNode; action: string }) {
  return (
    <form method="get" action={action} className="no-print flex flex-wrap items-end gap-3 rounded-[var(--radius-lg)] border border-line bg-white/60 p-3" role="search">
      {children}
    </form>
  );
}
