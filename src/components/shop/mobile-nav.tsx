"use client";
import Link from "next/link";
import { useDismiss } from "@/components/ui/use-dismiss";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

export function MobileNav({ links }: { links: Array<{ href: string; label: string; sub?: string }> }) {
  const [open, setOpen] = useState(false);
  useDismiss(open, () => setOpen(false));
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (
    <div className="lg:hidden">
      <button aria-expanded={open} aria-controls="mobil-menu" aria-label={open ? "Menü bezárása" : "Menü megnyitása"} onClick={() => setOpen((o) => !o)} className="flex size-10 items-center justify-center rounded-full hover:bg-ink/5">
        {open ? <X className="size-5" strokeWidth={1.6} /> : <Menu className="size-5" strokeWidth={1.6} />}
      </button>
      {open && (
        <nav id="mobil-menu" className="absolute inset-x-0 top-full border-b border-line bg-paper px-4 pb-6 shadow-[var(--shadow-soft)]">
          <ul className="divide-y divide-line">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="flex items-baseline justify-between py-3.5">
                  <span className="font-display text-2xl">{l.label}</span>
                  {l.sub && <span className="tracked text-[0.6rem] text-muted">{l.sub}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
