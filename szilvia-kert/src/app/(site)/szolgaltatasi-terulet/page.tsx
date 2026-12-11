import type { Metadata } from "next";
import Link from "next/link";
import { AreaMap } from "@/components/area-map";
import { ClosingCta } from "@/components/closing-cta";
import { PageHeader } from "@/components/page-header";
import { formatPhone, SITE } from "@/config/site";
import { AREAS } from "@/content/areas";
import { serviceBySlug, serviceHref } from "@/content/services";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Kertgondozás Hévíz, Gyenesdiás, Keszthely környéke",
  description: "Kertfenntartás és kertépítés Keszthelyen, Hévízen, Gyenesdiáson, Vonyarcvashegyen és Balatongyörökön. Nézze meg, hol dolgozunk, és melyik településen mi a jellemző munka.",
  path: "/szolgaltatasi-terulet",
});

export default function AreaPage() {
  return (
    <>
      <PageHeader crumbs={[{ name: "Hol dolgozunk", path: "/szolgaltatasi-terulet" }]} title="Kertgondozás a Balaton nyugati partján" lead="Keszthelyről indulunk, és nagyjából 30 kilométeres körzetben vállalunk munkát – a térképen a szaggatott kör jelöli." />

      <section className="wrap grid gap-8 pb-10 md:pb-14 lg:grid-cols-[1fr_1fr] lg:items-start lg:gap-12">
        <AreaMap className="w-full lg:sticky lg:top-24" />
        <div className="border-t border-ink/15">
          {AREAS.map((a) => (
            <article key={a.slug} id={a.slug} className="border-b border-ink/15 py-6">
              <h2 className="display-3 text-yew">Kertgondozás {a.inTown}</h2>
              <p className="mt-2">{a.text}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {a.typical.map((slug) => {
                  const s = serviceBySlug(slug);
                  return s ? (
                    <li key={slug}>
                      <Link href={serviceHref(slug)} className="inline-block rounded-full bg-mist px-3.5 py-1.5 text-[0.9375rem] font-medium text-yew hover:bg-balaton/50">{s.name}</Link>
                    </li>
                  ) : null;
                })}
              </ul>
            </article>
          ))}
          <p className="pt-6 text-ink-soft">
            Nincs a listán az Ön települése? A környező településekre is eljutunk, ha a munka és a távolság engedi. Hívjon:{" "}
            <a href={`tel:${SITE.phone}`} className="link whitespace-nowrap">{formatPhone(SITE.phone)}</a>
          </p>
        </div>
      </section>

      <ClosingCta />
    </>
  );
}
