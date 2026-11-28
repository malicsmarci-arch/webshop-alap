"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export const ACCOUNT_NAV = [
  { href: "/fiokom", label: "Áttekintés" },
  { href: "/fiokom/rendelesek", label: "Rendelések" },
  { href: "/fiokom/kedvencek", label: "Kedvencek" },
  { href: "/fiokom/cimek", label: "Címek" },
  { href: "/fiokom/profil", label: "Profil és adatok" },
];

export function AccountNav() {
  const path = usePathname();
  const active = (href: string) => (href === "/fiokom" ? path === "/fiokom" : path.startsWith(href));
  return (
    <nav aria-label="Fiók menü" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <ul className="flex min-w-max gap-1 border-b border-line md:min-w-0 md:flex-col md:gap-0.5 md:border-0">
        {ACCOUNT_NAV.map((n) => (
          <li key={n.href}>
            <Link
              href={n.href}
              aria-current={active(n.href) ? "page" : undefined}
              className={cn(
                "block border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors md:rounded-[var(--radius-md)] md:border-b-0 md:px-3.5 md:py-2",
                active(n.href) ? "border-ink font-medium text-ink md:bg-white md:shadow-[var(--shadow-soft)]" : "border-transparent text-muted hover:text-ink md:hover:bg-white/60",
              )}
            >
              {n.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
