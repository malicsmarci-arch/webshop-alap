import type { Metadata } from "next";
import Link from "next/link";
import { AreaMap } from "@/components/area-map";
import { ClosingCta } from "@/components/closing-cta";
import { PageHeader } from "@/components/page-header";
import { AREAS } from "@/content/areas";
import { serviceBySlug, serviceHref } from "@/content/services";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Kertgondozás Hévíz, Gyenesdiás, Keszthely környéke",
  description: "Kertgondozás és kertfenntartás Keszthelyen, Hévízen, Gyenesdiáson, Vonyarcvashegyen és Balatongyörökön. Nézze meg, hol dolgozom, és melyik településen mi a jellemző munka.",
  path: "/szolgaltatasi-terulet",
});

export default function AreaPage() {
  return (
    <>
      <PageHeader crumbs={[{ name: "Hol dolgozom", path: "/szolgaltatasi-terulet" }]} title="Kertgondozás a Balaton nyugati partján" lead="Keszthelyről indulok, és a Keszthelyi-öböl körüli településeken dolgozom. Minden kert más – és minden településnek megvan a maga jellemző kertje is." />

      <section className="wrap pb-16 md:pb-24">
        <AreaMap className="w-full max-w-3xl" />
        <nav aria-label="Települések" className="mt-8">
          <ul className="flex flex-wrap gap-2.5">
            {AREAS.map((a) => (
              <li key={a.slug}>
                <a href={`#${a.slug}`} className="inline-block rounded-full border border-ink/25 px-4 py-2 font-medium hover:bg-mist">{a.name}</a>
              </li>
            ))}
          </ul>
        </nav>
      </section>

      <section className="wrap pb-20 md:pb-28">
        <div className="border-t border-ink/15">
          {AREAS.map((a) => (
            <article key={a.slug} id={a.slug} className="grid gap-x-16 gap-y-5 border-b border-ink/15 py-10 md:py-14 lg:grid-cols-[0.8fr_1.2fr]">
              <h2 className="display-3 text-yew">Kertgondozás {a.inTown}</h2>
              <div>
                <p className="max-w-[60ch] text-lg">{a.text}</p>
                <p className="mt-6 text-[0.9375rem] font-semibold text-ink-soft">Ami itt jellemzően jól jön</p>
                <ul className="mt-3 flex flex-wrap gap-2.5">
                  {a.typical.map((slug) => {
                    const s = serviceBySlug(slug);
                    return s ? (
                      <li key={slug}>
                        <Link href={serviceHref(slug)} className="inline-block rounded-full bg-mist px-4 py-2 font-medium text-yew hover:bg-balaton/50">{s.name}</Link>
                      </li>
                    ) : null;
                  })}
                </ul>
              </div>
            </article>
          ))}
        </div>
        <div className="mt-12 max-w-[60ch]">
          <h2 className="display-3">Nincs a listán az Ön települése?</h2>
          <p className="mt-4 text-ink-soft">
            A környező településekre is eljutok, ha a munka és a távolság engedi. Az{" "}
            <Link href="/ajanlatkeres" data-quote-cta className="link">ajánlatkérésben</Link> a „Máshol” lehetőségnél írja be, hol van a kert, és megírom, vállalom-e.
          </p>
        </div>
      </section>

      <ClosingCta />
    </>
  );
}
