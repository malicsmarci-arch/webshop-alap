"use client";
import Link from "next/link";
import { useDismiss } from "@/components/ui/use-dismiss";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BookOpen, Building2, FileText, Hammer, LayoutDashboard, Mail, Megaphone, Menu, Package, Plug, Ruler, ScrollText, Settings, ShieldCheck, ShoppingCart, Tags, Truck, Undo2, Users, Warehouse, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Logo } from "@/components/brand/logo";
import type { AdminNavItem } from "./nav";

const ICONS = { BookOpen, Building2, FileText, Hammer, LayoutDashboard, Mail, Megaphone, Package, Plug, Ruler, ScrollText, Settings, ShieldCheck, ShoppingCart, Tags, Truck, Undo2, Users, Warehouse } as const;

export function AdminSidebar({ groups }: { groups: Array<{ group: string; items: AdminNavItem[] }> }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useDismiss(open, () => setOpen(false));
  const isActive = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  const nav = (
    <nav aria-label="Admin navigáció" className="space-y-6">
      {groups.map((g) => (
        <div key={g.group}>
          <p className="mb-1.5 px-3 text-[0.68rem] font-semibold tracking-[0.16em] text-paper/60 uppercase">{g.group}</p>
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const Icon = ICONS[it.icon as keyof typeof ICONS] ?? LayoutDashboard;
              return (
                <li key={it.href}>
                  <Link href={it.href} onClick={() => setOpen(false)} aria-current={isActive(it.href) ? "page" : undefined} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors", isActive(it.href) ? "bg-white/10 text-white" : "text-paper/70 hover:bg-white/5 hover:text-white")}>
                    <Icon className="size-4 shrink-0" aria-hidden />
                    {it.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
  return (
    <>
      <button className="fixed top-3 left-3 z-50 flex size-10 items-center justify-center rounded-full bg-ink text-paper lg:hidden" aria-label={open ? "Menü bezárása" : "Menü megnyitása"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>
      {open && <button type="button" aria-label="Menü bezárása (háttér)" className="fixed inset-0 z-30 bg-ink/40 backdrop-blur-[1px] lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={cn("fixed inset-y-0 left-0 z-40 w-64 overflow-y-auto bg-ink px-3 pt-16 pb-6 transition-transform lg:translate-x-0 lg:pt-6", open ? "translate-x-0" : "-translate-x-full")}>
        <Link href="/admin" className="mb-7 block px-3 text-paper" aria-label="Admin kezdőlap"><Logo size="sm" /><span className="tracked mt-2.5 block text-[0.62rem] text-paper/60">Vállalatirányítás</span></Link>
        {nav}
      </aside>
    </>
  );
}
