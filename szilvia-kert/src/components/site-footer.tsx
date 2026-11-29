import Link from "next/link";
import { formatPhone, SITE } from "@/config/site";
import { AREAS } from "@/content/areas";
import { hasGallery } from "@/content/gallery";
import { SERVICES, serviceHref } from "@/content/services";
import { LeafMark } from "./logo";

export function SiteFooter() {
  return (
    <footer className="bg-yew-deep text-white/85" data-track-place="lablec">
      <div className="wrap grid gap-12 py-14 md:grid-cols-[1.3fr_1fr_1fr] md:py-20">
        <div>
          <p className="flex items-center gap-2.5 font-display text-2xl text-white">
            <LeafMark className="text-primrose" />
            {SITE.name}
          </p>
          <p className="mt-4 max-w-sm">Kertgondozás {AREAS.map((a) => a.inTown).slice(0, 3).join(", ")} és a Balaton nyugati partján.</p>
          <ul className="mt-6 space-y-2">
            {SITE.phone && (
              <li>
                <a href={`tel:${SITE.phone}`} className="text-lg font-semibold text-white underline-offset-4 hover:underline">{formatPhone(SITE.phone)}</a>
                {SITE.phoneHours && <span className="block text-sm text-white/70">{SITE.phoneHours}</span>}
              </li>
            )}
            {SITE.email && (
              <li>
                <a href={`mailto:${SITE.email}`} className="text-white underline-offset-4 hover:underline">{SITE.email}</a>
              </li>
            )}
            <li>
              <Link href="/ajanlatkeres" data-quote-cta className="font-semibold text-primrose underline-offset-4 hover:underline">Ajánlatkérés fotóval</Link>
            </li>
          </ul>
        </div>

        <nav aria-label="Szolgáltatások">
          <h2 className="!font-sans text-base font-semibold tracking-normal text-white">Szolgáltatások</h2>
          <ul className="mt-4 space-y-2.5">
            {SERVICES.map((s) => (
              <li key={s.slug}>
                <Link href={serviceHref(s.slug)} className="underline-offset-4 hover:text-white hover:underline">{s.name}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="További oldalak">
          <h2 className="!font-sans text-base font-semibold tracking-normal text-white">Az oldalról</h2>
          <ul className="mt-4 space-y-2.5">
            <li><Link href="/szolgaltatasi-terulet" className="underline-offset-4 hover:text-white hover:underline">Hol dolgozom</Link></li>
            <li><Link href="/rolam" className="underline-offset-4 hover:text-white hover:underline">Rólam</Link></li>
            {hasGallery() && <li><Link href="/referenciak" className="underline-offset-4 hover:text-white hover:underline">Munkáim</Link></li>}
            <li><Link href="/ajanlatkeres" className="underline-offset-4 hover:text-white hover:underline">Kapcsolat és ajánlatkérés</Link></li>
            <li><Link href="/adatkezeles" className="underline-offset-4 hover:text-white hover:underline">Adatkezelési tájékoztató</Link></li>
            <li><Link href="/impresszum" className="underline-offset-4 hover:text-white hover:underline">Impresszum</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="wrap py-6 text-sm text-white/60">© {new Date().getFullYear()} {SITE.name}, {SITE.baseTown}</p>
      </div>
    </footer>
  );
}
