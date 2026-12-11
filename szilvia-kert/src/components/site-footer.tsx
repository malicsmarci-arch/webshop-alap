import Link from "next/link";
import { formatPhone, SITE } from "@/config/site";
import { AREAS } from "@/content/areas";
import { hasGallery } from "@/content/gallery";
import { SERVICES, serviceHref } from "@/content/services";
import { FacebookIcon } from "./facebook-icon";
import { LeafMark } from "./logo";

export function SiteFooter() {
  return (
    <footer className="bg-yew-deep text-white/85" data-track-place="lablec">
      <div className="wrap grid gap-10 py-12 md:grid-cols-[1.3fr_1fr_1fr] md:py-14">
        <div>
          <p className="flex items-center gap-2 font-display text-2xl font-bold text-white">
            <LeafMark className="text-primrose" />
            {SITE.name}
          </p>
          <p className="script mt-1 text-xl text-primrose">{SITE.slogan}</p>
          <p className="mt-4 max-w-sm">Kertfenntartás és kertépítés {AREAS.slice(0, 3).map((a) => a.inTown).join(", ")} és a Balaton nyugati partján.</p>
          <p className="mt-5">
            <a href={`tel:${SITE.phone}`} className="font-display text-2xl font-semibold text-white underline-offset-4 hover:underline">{formatPhone(SITE.phone)}</a>
            {SITE.phoneHours && <span className="block text-sm text-white/70">{SITE.phoneHours}</span>}
          </p>
          {SITE.social.facebook && (
            <p className="mt-4">
              <a href={SITE.social.facebook} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-semibold text-white underline-offset-4 hover:underline">
                <FacebookIcon /> Kövessen a Facebookon
              </a>
            </p>
          )}
        </div>

        <nav aria-label="Szolgáltatások">
          <h2 className="!font-sans text-base font-semibold tracking-normal text-white">Szolgáltatások</h2>
          <ul className="mt-3 space-y-2">
            {SERVICES.map((s) => (
              <li key={s.slug}>
                <Link href={serviceHref(s.slug)} className="underline-offset-4 hover:text-white hover:underline">{s.name}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="További oldalak">
          <h2 className="!font-sans text-base font-semibold tracking-normal text-white">Az oldalról</h2>
          <ul className="mt-3 space-y-2">
            <li><Link href="/szolgaltatasi-terulet" className="underline-offset-4 hover:text-white hover:underline">Hol dolgozunk</Link></li>
            <li><Link href="/rolunk" className="underline-offset-4 hover:text-white hover:underline">Rólunk</Link></li>
            {hasGallery() && <li><Link href="/referenciak" className="underline-offset-4 hover:text-white hover:underline">Referenciák</Link></li>}
            <li><Link href="/kapcsolat" className="underline-offset-4 hover:text-white hover:underline">Kapcsolat</Link></li>
            <li><Link href="/adatkezeles" className="underline-offset-4 hover:text-white hover:underline">Adatkezelési tájékoztató</Link></li>
            <li><Link href="/impresszum" className="underline-offset-4 hover:text-white hover:underline">Impresszum</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="wrap py-5 text-sm text-white/60">
          © {new Date().getFullYear()} {SITE.name}, {SITE.baseTown}. A kertfotók illusztrációk.
        </p>
      </div>
    </footer>
  );
}
