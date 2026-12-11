import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BeforeAfter } from "@/components/before-after";
import { ClosingCta } from "@/components/closing-cta";
import { PhoneButton } from "@/components/cta";
import { PageHeader } from "@/components/page-header";
import { GALLERY, hasGallery } from "@/content/gallery";
import { serviceBySlug, serviceHref } from "@/content/services";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Referenciák – kertek előtte és utána",
  description: "Valódi kertgondozási munkák Keszthelyről és a Balaton nyugati partjáról: sövényvágás, kertrendezés, ágyások – előtte és utána fotókkal.",
  path: "/referenciak",
  // amíg nincs valódi referencia, a keresők ne indexeljenek egy üres oldalt
  noindex: !hasGallery(),
});

export default function GalleryPage() {
  return (
    <>
      <PageHeader crumbs={[{ name: "Referenciák", path: "/referenciak" }]} title="Kertek, ahol már dolgoztunk" lead={hasGallery() ? "Valódi munkák, valódi kertek. Ahol két kép van, a csúszkával összehasonlíthatja az előtte és az utána állapotot." : undefined} />

      {hasGallery() ? (
        <section className="wrap pb-12 md:pb-16">
          <ul className="grid gap-x-8 gap-y-14 md:grid-cols-2">
            {GALLERY.map((g) => {
              const service = g.service ? serviceBySlug(g.service) : undefined;
              return (
                <li key={g.id}>
                  <figure>
                    {g.before ? <BeforeAfter before={g.before} after={g.after} /> : <Image src={g.after.src} width={g.after.width} height={g.after.height} alt={g.after.alt} sizes="(min-width: 768px) 50vw, 100vw" className="aspect-[4/3] w-full rounded-2xl object-cover" />}
                    <figcaption className="mt-4">
                      <h2 className="font-display text-2xl">{g.title}</h2>
                      {g.town && <p className="mt-1 text-[0.9375rem] text-ink-soft">{g.town}</p>}
                      {g.description && <p className="mt-2 max-w-[52ch] text-ink-soft">{g.description}</p>}
                      {service && (
                        <Link href={serviceHref(service.slug)} className="link mt-3 inline-block">{service.name}</Link>
                      )}
                    </figcaption>
                  </figure>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <section className="wrap pb-12 md:pb-16">
          <div className="max-w-[56ch] rounded-3xl bg-mist p-8 md:p-10">
            <h2 className="display-3">A fotók hamarosan felkerülnek.</h2>
            <p className="mt-4 text-ink-soft">Ide csak valódi, általunk végzett munkák képei kerülnek. Addig is hívjon: megnézzük a kertjét, és megmondjuk, mit javaslunk.</p>
            <div className="mt-7" data-track-place="ures-galeria">
              <PhoneButton />
            </div>
          </div>
        </section>
      )}

      <ClosingCta title="Legyen a következő az Ön kertje." />
    </>
  );
}
