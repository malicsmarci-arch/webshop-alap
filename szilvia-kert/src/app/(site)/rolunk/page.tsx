import type { Metadata } from "next";
import Image from "next/image";
import { Award, CalendarCheck, MapPin, Sprout } from "lucide-react";
import aboutImage from "@/assets/evelok-terasz.jpg";
import { ClosingCta } from "@/components/closing-cta";
import { PageHeader } from "@/components/page-header";
import { SITE, STRENGTHS } from "@/config/site";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: `Rólunk – ${SITE.name}, kertész Keszthelyen`,
  description: "Közel 20 év dísznövénykertész tapasztalat, szakirányú végzettség, helyi kötődés. Kertfenntartás és kertépítés Keszthelyen és a Balaton nyugati partján.",
  path: "/rolunk",
});

/**
 * Csak az szerepel, amit Szilvia megerősített (végzettség, közel 20 év tapasztalat, helyi szolgáltatás, rugalmas
 * időpont). Részletes bemutatkozás és valódi portré a src/config/site.ts `bio` és `portrait` mezőjébe kerülhet.
 */
const ICONS = [Award, Sprout, MapPin, CalendarCheck];
const PRINCIPLES = [
  { title: "Minden munkát megnézünk", text: "Ajánlatot a helyszíni megtekintés után adunk – így arra szól, amire a kertnek valóban szüksége van." },
  { title: "Azt mondjuk, amit vállalni tudunk", text: "Ha egy munka nem nekünk való – például egy nagy fa kivágása –, azt előre megmondjuk." },
  { title: "Rendet hagyunk magunk után", text: "A nyesedék, a lomb és az ágak nem maradnak a kert sarkában: összegyűjtjük, és igény szerint elszállítjuk." },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader crumbs={[{ name: "Rólunk", path: "/rolunk" }]} title="Szakértelem, tapasztalat, helyi kötődés" />

      <section className="wrap grid gap-8 pb-10 md:pb-14 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-12">
        {SITE.portrait ? (
          <Image src={SITE.portrait.src} width={SITE.portrait.width} height={SITE.portrait.height} alt={SITE.portrait.alt} priority sizes="(min-width: 1024px) 40vw, 100vw" className="aspect-[4/3] w-full rounded-3xl object-cover" />
        ) : (
          <Image src={aboutImage} alt="Virágzó évelőágyás egy terasz mellett (illusztráció)" priority placeholder="blur" sizes="(min-width: 1024px) 40vw, 100vw" className="aspect-[4/3] w-full rounded-3xl object-cover" />
        )}
        <div className="max-w-[60ch] space-y-4 text-lg">
          {SITE.bio ? (
            SITE.bio.map((p) => <p key={p}>{p}</p>)
          ) : (
            <>
              <p>Közel 20 év dísznövénykertész tapasztalattal segítünk abban, hogy kertje egész évben szép, élhető és könnyen fenntartható legyen.</p>
              <p>Keszthelyen és a Balaton nyugati partján dolgozunk: családi kertekben, nyaralókban, társasházak és cégek zöldterületein. Egyetlen fűnyírásra ugyanúgy hívhat minket, mint egész éves kertfenntartásra vagy egy új kert kialakítására.</p>
            </>
          )}
        </div>
      </section>

      <section className="bg-mist" aria-labelledby="erossegek">
        <div className="wrap section">
          <h2 id="erossegek" className="display-3">Amire számíthat</h2>
          <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-6 lg:grid-cols-4">
            {STRENGTHS.map((p, i) => {
              const Icon = ICONS[i];
              return (
                <li key={p.title}>
                  <Icon aria-hidden size={30} strokeWidth={1.6} className="text-lawn" />
                  <p className="mt-2 font-display text-lg font-semibold leading-tight">{p.title}</p>
                  <p className="mt-1 text-[0.9375rem] text-ink-soft">{p.text}</p>
                </li>
              );
            })}
          </ul>
          <ul className="mt-8 grid gap-5 border-t border-line pt-6 md:grid-cols-3">
            {PRINCIPLES.map((p) => (
              <li key={p.title}>
                <h3 className="font-display text-lg font-semibold">{p.title}</h3>
                <p className="mt-1 text-ink-soft">{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <ClosingCta />
    </>
  );
}
