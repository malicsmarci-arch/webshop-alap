import Link from "next/link";
import { Search, ShoppingBag, User } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";
import { getCart } from "@/server/services/cart";
import { BRAND, DIVISIONS, DIVISION_ORDER } from "@/config/brand";
import { Logo } from "@/components/brand/logo";
import { MobileNav } from "./mobile-nav";

/** Fő navigáció: az üzletágak magyar, keresőbarát címkével + almárka-jelöléssel */
export const NAV = [
  ...DIVISION_ORDER.map((k) => ({ href: DIVISIONS[k].href, label: DIVISIONS[k].label, division: DIVISIONS[k].suffix, accent: DIVISIONS[k].accent })),
  { href: "/utmutatok", label: "Útmutatók", division: "Tudástár", accent: "var(--color-muted)" },
];

export async function Header() {
  const [user, cart] = await Promise.all([getCurrentUser(), getCart()]);
  const count = cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
  const accountHref = !user ? "/belepes" : user.kind === "STAFF" ? "/admin" : user.kind === "PARTNER" ? "/partner" : "/fiokom";
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/92 backdrop-blur-md">
      <div className="container-page relative flex h-16 items-center justify-between gap-4 md:h-[4.5rem]">
        <div className="flex items-center gap-2">
          <MobileNav links={[...NAV.map((n) => ({ href: n.href, label: n.label, sub: n.division })), { href: "/kereses", label: "Keresés" }, { href: accountHref, label: user ? "Fiókom" : "Belépés" }]} />
          <Link href="/" aria-label={`${BRAND.name} – kezdőlap`} className="text-ink"><Logo size="md" /></Link>
        </div>
        <nav aria-label="Fő navigáció" className="hidden lg:block">
          <ul className="flex items-center gap-0.5">
            {NAV.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="group flex flex-col items-start rounded-[var(--radius-md)] px-3.5 py-1.5 transition-colors hover:bg-ink/[0.04]">
                  <span className="text-[0.58rem] font-semibold tracking-[0.3em] uppercase transition-colors" style={{ color: l.accent }}>{l.division}</span>
                  <span className="text-[0.9rem] text-graphite group-hover:text-ink">{l.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-1">
          <Link href="/kereses" aria-label="Keresés" className="hidden size-10 items-center justify-center rounded-full hover:bg-ink/5 sm:flex"><Search className="size-[1.1rem]" strokeWidth={1.6} /></Link>
          <Link href={accountHref} aria-label={user ? `Fiókom (${user.name})` : "Belépés"} className="flex size-10 items-center justify-center rounded-full hover:bg-ink/5"><User className="size-[1.1rem]" strokeWidth={1.6} /></Link>
          <Link href="/kosar" aria-label={`Kosár, ${count} tétel`} className="relative flex size-10 items-center justify-center rounded-full hover:bg-ink/5">
            <ShoppingBag className="size-[1.1rem]" strokeWidth={1.6} />
            {count > 0 && <span data-testid="cart-count" className="absolute -top-0.5 -right-0.5 flex min-w-5 items-center justify-center rounded-full bg-bronze-dark px-1 text-[0.66rem] font-semibold text-white tabular">{count}</span>}
          </Link>
        </div>
      </div>
    </header>
  );
}
