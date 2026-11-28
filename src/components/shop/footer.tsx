import Link from "next/link";
import { BRAND, DIVISIONS, DIVISION_ORDER, divisionName } from "@/config/brand";
import { Logo } from "@/components/brand/logo";

const DIVISION_LINKS: Record<string, Array<[string, string]>> = {
  shop: [["/termekek", "Összes termék"], ["/kereses", "Keresés"], ["/osszehasonlitas", "Összehasonlítás"], ["/fiokom", "Fiókom"]],
  pro: [["/partnereknek", "Partnerprogram"], ["/partnereknek/regisztracio", "Partneri regisztráció"], ["/partner", "Partnerportál belépés"]],
};

export function Footer() {
  return (
    <footer className="mt-28 bg-ink text-paper/75">
      <div className="container-page grid gap-12 py-16 lg:grid-cols-[1.3fr_repeat(2,1fr)]">
        <div className="space-y-5">
          <span className="text-paper"><Logo size="md" /></span>
          <p className="max-w-xs text-sm leading-relaxed">{BRAND.shortDescription}</p>
          <ul className="space-y-1.5 text-sm">
            <li><Link className="hover:text-white" href="/utmutatok">Útmutatók</Link></li>
            <li><Link className="hover:text-white" href="/info/szallitasi-informaciok">Szállítás</Link></li>
            <li><Link className="hover:text-white" href="/info/aszf">ÁSZF</Link> · <Link className="hover:text-white" href="/info/adatkezelesi-tajekoztato">Adatkezelés</Link></li>
          </ul>
        </div>
        {DIVISION_ORDER.map((k) => (
          <div key={k}>
            <p className="mb-1 text-[0.62rem] font-semibold tracking-[0.3em] text-paper uppercase">{divisionName(k)}</p>
            <p className="mb-4 text-xs text-paper/60">{DIVISIONS[k].label}</p>
            <ul className="space-y-0.5 text-sm">
              {DIVISION_LINKS[k].map(([href, label]) => <li key={href}><Link className="inline-block py-1.5 hover:text-white" href={href}>{label}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-paper/60 md:flex-row md:justify-between">
          <p>© {new Date().getFullYear()} {BRAND.legalName}</p>
          <p>Fejlesztői előnézet – minden ár, készlet és rendelés DEMÓ / TESZT adat.</p>
        </div>
      </div>
    </footer>
  );
}
