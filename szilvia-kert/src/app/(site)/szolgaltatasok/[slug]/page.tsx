import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Check, Info } from "lucide-react";
import { ClosingCta } from "@/components/closing-cta";
import { CtaPair } from "@/components/cta";
import { FaqList } from "@/components/faq-list";
import { JsonLd } from "@/components/json-ld";
import { PageHeader } from "@/components/page-header";
import { TrackView } from "@/components/track-view";
import { AREAS } from "@/content/areas";
import { SERVICES, serviceBySlug, serviceHref } from "@/content/services";
import { faqSchema, pageMeta, serviceSchema } from "@/lib/seo";

export const dynamicParams = false;
export const generateStaticParams = () => SERVICES.map((s) => ({ slug: s.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = serviceBySlug((await params).slug);
  if (!s) return {};
  return pageMeta({ title: s.metaTitle, description: s.metaDescription, path: serviceHref(s.slug), absoluteTitle: true });
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const s = serviceBySlug((await params).slug);
  if (!s) notFound();
  const related = s.related.map(serviceBySlug).filter((r) => r !== undefined);

  return (
    <>
      <JsonLd data={serviceSchema(s)} />
      <JsonLd data={faqSchema(s.faq)} />
      <TrackView name="service_view" detail={s.slug} />

      <PageHeader crumbs={[{ name: "Szolgáltatások", path: "/szolgaltatasok" }, { name: s.name, path: serviceHref(s.slug) }]} title={s.h1} lead={s.lead}>
        <CtaPair service={s.quoteId} place="szolgaltatas-fej" className="mt-8" />
      </PageHeader>

      {/* a látogató helyzete → megoldás */}
      <section className="bg-mist" aria-labelledby="helyzetek">
        <div className="wrap py-16 md:py-24">
          <h2 id="helyzetek" className="display-3">Ismerős valamelyik?</h2>
          <ul className="mt-10 grid gap-x-12 gap-y-10 md:grid-cols-2">
            {s.problems.map((p) => (
              <li key={p.title} className="border-t-2 border-yew pt-5">
                <h3 className="font-display text-[1.5rem] leading-tight">{p.title}</h3>
                <p className="mt-3 max-w-[52ch] text-ink-soft">{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="wrap grid gap-14 py-16 md:py-24 lg:grid-cols-[1.2fr_0.8fr] lg:gap-20">
        <div>
          <h2 className="display-3">Mit tartalmaz a munka?</h2>
          <ul className="mt-8 divide-y divide-line border-y border-line">
            {s.included.map((i) => (
              <li key={i.title} className="flex gap-4 py-5">
                <span className="mt-1 grid size-6 flex-none place-items-center rounded-full bg-primrose">
                  <Check aria-hidden size={15} strokeWidth={3} />
                </span>
                <span>
                  <strong className="block font-semibold">{i.title}</strong>
                  <span className="text-ink-soft">{i.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-6">
          <div className="rounded-3xl bg-yew p-7 text-white">
            <h2 className="font-display text-2xl">{s.season.title}</h2>
            <p className="mt-3 text-white/85">{s.season.text}</p>
          </div>
          <div className="rounded-3xl bg-white/70 p-7 ring-1 ring-line">
            <h2 className="flex items-center gap-2 font-display text-2xl">
              <Info aria-hidden size={20} className="text-lawn" /> Jó tudni
            </h2>
            <ul className="mt-3 space-y-3 text-ink-soft">
              {s.goodToKnow.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </div>
          <p className="text-ink-soft">
            Ezt a munkát {AREAS.slice(0, -1).map((a) => a.inTown).join(", ")} és {AREAS[AREAS.length - 1].inTown} is vállalom.{" "}
            <Link href="/szolgaltatasi-terulet" className="link">Hol dolgozom?</Link>
          </p>
        </div>
      </section>

      <section className="bg-mist" aria-labelledby="gyik">
        <div className="wrap grid gap-8 py-16 md:py-24 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
          <h2 id="gyik" className="display-3">Kérdések és válaszok</h2>
          <FaqList items={s.faq} />
        </div>
      </section>

      <section className="wrap py-16 md:py-24" aria-labelledby="kapcsolodo">
        <h2 id="kapcsolodo" className="display-3">Gyakran együtt kérik</h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {related.map((r) => (
            <li key={r.slug}>
              <Link href={serviceHref(r.slug)} className="group flex h-full flex-col justify-between gap-6 rounded-3xl bg-white/70 p-6 ring-1 ring-line hover:bg-white">
                <span>
                  <span className="block font-display text-[1.375rem] leading-tight text-yew">{r.situation}</span>
                  <span className="mt-2 block text-[0.9375rem] text-ink-soft">{r.answer}</span>
                </span>
                <span className="flex items-center gap-1.5 text-[0.9375rem] font-semibold text-lawn">
                  {r.name} <ArrowUpRight aria-hidden size={17} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <ClosingCta service={s.quoteId} title={`${s.name}: kérjen ajánlatot.`} />
    </>
  );
}
