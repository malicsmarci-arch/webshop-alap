"use client";
import Link from "next/link";
import { useDismiss } from "@/components/ui/use-dismiss";
import { Logo } from "@/components/brand/logo";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Building2, FileText, FolderKanban, LayoutDashboard, Menu, Package, ScrollText, Tags, Users, X, Zap } from "lucide-react";
import { cn } from "@/lib/cn";

const ICONS = { LayoutDashboard, Zap, Package, FileText, FolderKanban, Tags, ScrollText, Users, Building2 } as const;
export interface PartnerNavItem { href: string; label: string; icon: keyof typeof ICONS }

export function PartnerSidebar({ items, company, roleLabel }: { items: PartnerNavItem[]; company: string; roleLabel: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useDismiss(open, () => setOpen(false));
  useEffect(() => setOpen(false), [path]);
  const isActive = (href: string) => (href === "/partner" ? path === "/partner" : path.startsWith(href));
  return (
    <>
      <button className="fixed top-3 left-3 z-50 flex size-10 items-center justify-center rounded-full border border-line bg-white text-ink shadow-[var(--shadow-soft)] lg:hidden" aria-label={open ? "Menü bezárása" : "Menü megnyitása"} aria-expanded={open} aria-controls="partner-nav" onClick={() => setOpen((o) => !o)}>
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>
      {open && <div className="fixed inset-0 z-30 bg-ink/20 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      {open && <button type="button" aria-label="Menü bezárása (háttér)" className="fixed inset-0 z-30 bg-ink/40 backdrop-blur-[1px] lg:hidden" onClick={() => setOpen(false)} />}
      <aside id="partner-nav" className={cn("fixed inset-y-0 left-0 z-40 flex w-64 flex-col overflow-y-auto border-r border-line bg-white px-3 pt-16 pb-6 transition-transform lg:translate-x-0 lg:pt-6", open ? "translate-x-0" : "-translate-x-full")}>
        <Link href="/partner" className="mb-2 block px-3 text-ink" aria-label="Partnerportál kezdőlap"><Logo size="sm" division="pro" /></Link>
        <div className="mx-3 mb-6 mt-3 rounded-[var(--radius-md)] bg-paper-2 px-3 py-2.5">
          <p className="truncate text-sm font-medium" title={company}>{company}</p>
          <p className="text-xs text-muted">{roleLabel}</p>
        </div>
        <nav aria-label="Partneri navigáció">
          <ul className="space-y-0.5">
            {items.map((it) => {
              const Icon = ICONS[it.icon];
              return (
                <li key={it.href}>
                  <Link href={it.href} aria-current={isActive(it.href) ? "page" : undefined} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors", isActive(it.href) ? "bg-ink text-paper" : "text-graphite hover:bg-paper-2 hover:text-ink")}>
                    <Icon className="size-4 shrink-0" aria-hidden />
                    {it.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="mt-auto px-3 pt-8 text-xs text-muted">
          <Link href="/termekek" className="block py-1 hover:text-ink">Webshop (partneri árakkal)</Link>
        </div>
      </aside>
    </>
  );
}
