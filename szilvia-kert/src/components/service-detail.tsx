import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Check, Info } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ClosingCta } from "@/components/closing-cta";
import { CallCta } from "@/components/cta";
import { FaqList } from "@/components/faq-list";
import { JsonLd } from "@/components/json-ld";
import { TrackView } from "@/components/track-view";
import { serviceBySlug, serviceHref, type Service } from "@/content/services";
import { faqSchema, serviceSchema } from "@/lib/seo";

/** Egy szolgáltatás oldala. Tömör: fejrész képpel és hívásgombbal, mit tartalmaz, mikor időszerű, kérdések. */
export function ServiceDetail({ service: s }: { service: Service }) {
  const related = s.related.map(serviceBySlug).filter((r) => r !== undefined);
  const crumbs = s.group === "epites" ? [{ name: s.name, path: serviceHref(s.slug) }] : [{ name: "Szolgáltatások", path: "/szolgaltatasok" }, { name: s.name, path: serviceHref(s.slug) }];
  return (
    <>
      <JsonLd data={serviceSchema(s)} />
      <JsonLd data={faqSchema(s.faq)} />
      <TrackView name="service_view" detail={s.slug} />

      <section className="wrap grid gap-8 pb-10 pt-6 md:pb-14 md:pt-9 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-12">
        <div>
          <Breadcrumbs items={crumbs} />
          <h1 className="display-2 mt-4">{s.h1}</h1>
          <p className="lead mt-3 text-ink-soft">{s.summary}</p>
          <CallCta place="szolgaltatas-fej" className="mt-6" />
        </div>
        <Image src={s.image} alt={s.imageAlt} priority placeholder="blur" sizes="(min-width: 1024px) 42vw, 100vw" className="aspect-[3/2] w-full rounded-3xl object-cover" />
      </section>

      <section className="bg-mist">
        <div className="wrap section grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <div>
            <h2 className="display-3">Mit vállalunk?</h2>
            <ul className="mt-5 space-y-3">
              {s.included.map((i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-6 flex-none place-items-center rounded-full bg-primrose">
                    <Check aria-hidden size={15} strokeWidth={3} />
                  </span>
                  <span className="font-medium">{i}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-5">
            <div className="rounded-2xl bg-yew p-6 text-white">
              <h2 className="font-display text-xl font-semibold">Mikor időszerű?</h2>
              <p className="mt-2 text-white/85">{s.season}</p>
            </div>
            <div className="rounded-2xl bg-white/80 p-6 ring-1 ring-line">
              <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
                <Info aria-hidden size={19} className="text-lawn" /> Jó tudni!
              </h2>
              <ul className="mt-2 space-y-2 text-ink-soft">
                {s.goodToKnow.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap section grid gap-6 lg:grid-cols-[0.7fr_1.3fr] lg:gap-12" aria-labelledby="gyik">
        <h2 id="gyik" className="display-3">Kérdések és válaszok</h2>
        <FaqList items={s.faq} />
      </section>

      <section className="wrap pb-12 md:pb-16" aria-labelledby="kapcsolodo">
        <h2 id="kapcsolodo" className="display-3">Kapcsolódó szolgáltatások</h2>
        <ul className="mt-5 grid gap-3 md:grid-cols-3">
          {related.map((r) => (
            <li key={r.slug}>
              <Link href={serviceHref(r.slug)} className="group flex h-full items-center justify-between gap-4 rounded-2xl bg-white/80 p-5 font-semibold text-yew ring-1 ring-line hover:bg-white">
                {r.name}
                <ArrowUpRight aria-hidden size={18} className="flex-none text-lawn transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <ClosingCta title={`${s.name}: hívjon, megnézzük.`} />
    </>
  );
}
