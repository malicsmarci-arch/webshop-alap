import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Package, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { ProductCard } from "@/components/shop/product-card";
import { DivisionTag } from "@/components/brand/logo";
import { JsonLd } from "@/components/seo/json-ld";
import { searchProducts, getCategories } from "@/server/services/catalog";
import { db } from "@/server/db";
import { APP_URL, BRAND, DIVISIONS } from "@/config/brand";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: `${BRAND.name} – ${BRAND.taglineShort}` },
  description: BRAND.shortDescription,
  alternates: { canonical: "/" },
};

const PROMISES = [
  { icon: Truck, title: "Gyors szállítás", text: "Csomagpontra vagy házhoz, 1–3 munkanap alatt." },
  { icon: Package, title: "Raktárról", text: "A termékoldalon látod, mi van készleten." },
  { icon: ShieldCheck, title: "Biztonságos fizetés", text: "Bankkártya, átutalás vagy fizetés átvételkor." },
  { icon: Sparkles, title: "Partnerprogram", text: "Cégeknek és viszonteladóknak partneri árak." },
];

export default async function HomePage() {
  const [products, categories, guides] = await Promise.all([
    searchProducts({}, { pageSize: 8 }),
    getCategories(),
    db.contentPage.findMany({ where: { isPublished: true, type: "GUIDE" }, take: 3, orderBy: { publishedAt: "desc" } }),
  ]);
  const ld = { "@context": "https://schema.org", "@type": "WebSite", name: BRAND.name, url: APP_URL, potentialAction: { "@type": "SearchAction", target: `${APP_URL}/kereses?q={search_term_string}`, "query-input": "required name=search_term_string" } };

  return (
    <>
      <JsonLd data={ld} />
      {/* NYITÓ */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="container-page grid items-center gap-10 py-14 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div className="space-y-6">
            <DivisionTag division="shop" className="text-muted" />
            <h1 className="text-[2.8rem] leading-[1.02] md:text-6xl">{BRAND.tagline}</h1>
            <p className="max-w-xl text-lg text-muted">{BRAND.shortDescription}</p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/termekek" size="lg">Vásárlás <ArrowRight className="size-4" aria-hidden /></ButtonLink>
              <ButtonLink href="/partnereknek" variant="outline" size="lg">Partnerprogram</ButtonLink>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3" aria-hidden>
            {["#2f5d62", "#4f8a8b", "#a7c4bc", "#dfe8e3", "#d9b26f", "#2a2724"].map((c, i) => (
              <div key={c} className="aspect-square rounded-full shadow-[var(--shadow-soft)]" style={{ background: `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${c} 50%, white), ${c} 72%)`, transform: `translateY(${i % 2 ? 14 : 0}px)` }} />
            ))}
          </div>
        </div>
      </section>

      {/* KATEGÓRIÁK */}
      {categories.length > 0 && (
        <section aria-labelledby="kategoriak" className="container-page py-14">
          <h2 id="kategoriak" className="text-3xl md:text-4xl">Kategóriák</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/termekek/${c.slug}`} className="flex items-center justify-between rounded-[var(--radius-lg)] border border-line bg-white/60 px-5 py-4 transition-colors hover:border-graphite">
                  <span className="font-medium">{c.name}</span>
                  <span className="text-sm text-muted tabular">{c._count.products}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* KIEMELT TERMÉKEK */}
      <section aria-labelledby="kiemelt" className="container-page pb-16">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2 id="kiemelt" className="text-3xl md:text-4xl">Népszerű termékek</h2>
          <Link href="/termekek" className="link text-sm">Összes termék</Link>
        </div>
        <div className="grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-4">
          {products.items.map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
      </section>

      {/* ÍGÉRETEK */}
      <section className="border-y border-line bg-white/45">
        <ul className="container-page grid gap-6 py-12 sm:grid-cols-2 lg:grid-cols-4">
          {PROMISES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <Icon className="mt-0.5 size-6 shrink-0 text-bronze" aria-hidden />
              <div><p className="font-medium">{title}</p><p className="text-sm text-muted">{text}</p></div>
            </li>
          ))}
        </ul>
      </section>

      {/* PARTNERPROGRAM */}
      <section className="container-page py-16">
        <div className="rounded-[var(--radius-xl)] bg-ink p-8 text-paper md:p-12">
          <DivisionTag division="pro" onDark className="text-paper/70" />
          <h2 className="mt-4 max-w-2xl text-3xl md:text-4xl">{DIVISIONS.pro.tagline}</h2>
          <p className="mt-3 max-w-2xl text-paper/75">{DIVISIONS.pro.description}</p>
          <ButtonLink href="/partnereknek" variant="outline" className="mt-6 border-paper/40 text-paper hover:bg-paper/10">Részletek</ButtonLink>
        </div>
      </section>

      {/* ÚTMUTATÓK */}
      {guides.length > 0 && (
        <section className="container-page pb-8">
          <div className="mb-8 flex items-end justify-between">
            <div><p className="eyebrow">Tudástár</p><h2 className="mt-3 text-4xl">Útmutatók</h2></div>
            <Link href="/utmutatok" className="link text-sm">Összes útmutató</Link>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {guides.map((g) => (
              <Link key={g.id} href={`/utmutatok/${g.slug}`} className="group rounded-[var(--radius-lg)] border border-line bg-white/60 p-6 transition-shadow hover:shadow-[var(--shadow-soft)]">
                <h3 className="font-display text-2xl leading-snug font-medium group-hover:text-bronze-dark">{g.title}</h3>
                <p className="mt-2 text-sm text-muted">{g.excerpt}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
