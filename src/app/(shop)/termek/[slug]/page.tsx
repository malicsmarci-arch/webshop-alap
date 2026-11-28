import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { getProductBySlug, availableStock } from "@/server/services/catalog";
import { getCurrentUser } from "@/server/auth/session";
import { pricingContextFor } from "@/server/services/pricing-context";
import { resolveUnitPrice } from "@/domain/pricing/pricing";
import { Breadcrumbs } from "@/components/ui/misc";
import { DemoBadge, Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { ProductGallery, ProductPurchase, type VariantView } from "@/components/shop/product-purchase";
import { ProductImage } from "@/components/shop/product-image";
import { CompareButton } from "@/components/shop/compare-button";
import { FavoriteButton } from "@/components/shop/favorite-button";
import { TrackOnMount } from "@/components/analytics/track-on-mount";
import { JsonLd } from "@/components/seo/json-ld";
import { renderMarkdown } from "@/lib/markdown";
import { formatHuf, gross } from "@/lib/format";
import { APP_URL, BRAND } from "@/config/brand";
import { trackServer } from "@/server/services/analytics";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getProductBySlug((await params).slug);
  if (!p) return { title: "A termék nem található" };
  return {
    title: p.seoTitle ?? p.name,
    description: p.seoDescription ?? p.shortDescription ?? undefined,
    alternates: { canonical: `/termek/${p.slug}` },
    openGraph: { title: p.name, description: p.shortDescription ?? undefined, type: "website" },
  };
}

const UNIT: Record<string, string> = { PIECE: "db", PACK: "csomag", SET: "szett" };

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProductBySlug((await params).slug);
  if (!p) notFound();
  const user = await getCurrentUser();
  const ctx = await pricingContextFor(user);
  const b2b = ctx.customerType === "B2B";
  const variants: VariantView[] = p.variants.map((v) => {
    const r = resolveUnitPrice({ variantId: v.id, categoryId: p.categoryId, quantity: 1, listPriceNet: v.priceNet, vatRate: p.vatRate }, ctx);
    return {
      id: v.id, sku: v.sku, name: v.name, colorHex: v.colorHex,
      unitNet: r.unitPriceNet, listNet: v.priceNet, vatRate: p.vatRate, available: availableStock(v), isAvailable: v.isAvailable,
      leadTimeDays: v.leadTimeDays,
      tiers: v.volumeTiers.filter((t) => t.audience === "ALL" || b2b).map((t) => ({ minQty: t.minQty, discountPct: t.discountPct })),
    };
  });
  const attrs = (p.attributes as Record<string, unknown> | null) ?? {};
  const quoteOnly = attrs.quoteOnly === true;
  const specs: Array<[string, string]> = [
    ...(p.brand ? [["Márka", p.brand] as [string, string]] : []),
    ["Kiszerelés", UNIT[p.sellUnit] + (p.unitsPerPack > 1 ? ` (${p.unitsPerPack} db)` : "")],
    ...(p.weightGrams ? [["Tömeg", `≈ ${(p.weightGrams / 1000).toLocaleString("hu-HU")} kg / ${UNIT[p.sellUnit]}`] as [string, string]] : []),
  ];
  // a szabad attribútumok közül csak azok, amelyek nem ismétlik a számított sorokat
  const DUPLICATE_ATTRS = new Set(["quoteOnly", ...specs.map(([k]) => k)]);
  specs.push(...Object.entries(attrs).filter(([k]) => !DUPLICATE_ATTRS.has(k)).map(([k, v]) => [k, String(v)] as [string, string]));
  const minGross = Math.min(...variants.map((v) => v.unitNet + Math.round(v.unitNet * v.vatRate / 100)));
  await trackServer("product_view", { slug: p.slug }, user?.id, null, `/termek/${p.slug}`);

  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    sku: p.sku,
    description: p.shortDescription,
    brand: { "@type": "Brand", name: p.brand ?? BRAND.name },
    category: p.category.name,
    url: `${APP_URL}/termek/${p.slug}`,
    ...(quoteOnly ? {} : {
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "HUF",
        lowPrice: minGross,
        highPrice: Math.max(...variants.map((v) => v.unitNet + Math.round(v.unitNet * v.vatRate / 100))),
        offerCount: variants.length,
        availability: variants.some((v) => v.available > 0) ? "https://schema.org/InStock" : "https://schema.org/BackOrder",
      },
    }),
  };
  const crumbs = [{ label: "Kezdőlap", href: "/" }, { label: "Termékek", href: "/termekek" }, { label: p.category.name, href: `/termekek/${p.category.slug}` }, { label: p.name }];
  const crumbLd = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, ...(c.href ? { item: `${APP_URL}${c.href}` } : {}) })) };

  return (
    <div className="container-page pt-8 pb-28 md:py-12">
      <JsonLd data={ld} />
      <JsonLd data={crumbLd} />
      <TrackOnMount name="product_view" params={{ slug: p.slug, value: minGross, currency: "HUF" }} />
      <Breadcrumbs items={crumbs} />
      <div className="mt-6 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div>
          <ProductGallery images={p.images.filter((im) => !im.src.startsWith("placeholder:")).map((im) => ({ src: im.src, alt: im.alt }))} variants={variants} name={p.name} />
        </div>
        <div className="space-y-6">
          <div className="space-y-3">
            {p.brand && <p className="text-sm tracking-wide text-muted uppercase">{p.brand}</p>}
            <div className="flex flex-wrap gap-2"><Badge tone="oak">{p.category.name}</Badge>{p.isDemo && <DemoBadge label="Demó termékadat" />}</div>
            <h1 className="text-3xl leading-tight md:text-4xl">{p.name}</h1>
            {p.shortDescription && <p className="text-lg text-muted">{p.shortDescription}</p>}
          </div>
          {p.isDemo && <Notice kind="demo">Fejlesztői demó: az ár, a készlet és a termékadatok szintetikusak, nem valós beszállítói adatok.</Notice>}
          <ProductPurchase variants={variants} b2b={b2b} quoteOnly={quoteOnly} unitLabel={UNIT[p.sellUnit]} />
          <div className="flex flex-wrap items-center gap-4"><CompareButton slug={p.slug} /><FavoriteButton productId={p.id} variant="pill" /></div>
        </div>
      </div>

      <div className="mt-16 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <section aria-labelledby="leiras">
          <h2 id="leiras" className="text-2xl">Leírás</h2>
          {p.description && <div className="prose-vf mt-3" dangerouslySetInnerHTML={{ __html: renderMarkdown(p.description) }} />}
        </section>
        <section aria-labelledby="adatok" className="space-y-8">
          <div>
            <h2 id="adatok" className="text-2xl">Termékadatok</h2>
            <dl className="mt-3 divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-white/60 text-sm">
              {specs.map(([k, v], i) => (
                <div key={`${i}-${k}`} className="grid grid-cols-[1fr_1.4fr] gap-3 px-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="tabular">{v}</dd></div>
              ))}
            </dl>
          </div>
          {p.documents.length > 0 && (
            <div>
              <h3 className="font-display text-2xl">Dokumentumok</h3>
              <ul className="mt-3 space-y-2 text-sm">
                {p.documents.map((d) => (
                  <li key={d.id} className="flex items-center gap-2"><FileText className="size-4 text-oak-dark" aria-hidden />{d.url ? <Link className="link" href={d.url}>{d.title}</Link> : <span className="text-muted">{d.title}</span>}</li>
                ))}
              </ul>
            </div>
          )}
          {p.accessoryLinks.length > 0 && (
            <div>
              <h3 className="font-display text-2xl">Kapcsolódó termékek</h3>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {p.accessoryLinks.map((a) => (
                  <li key={a.id}>
                    <Link href={`/termek/${a.accessory.slug}`} className="flex items-center gap-3 rounded-[var(--radius-md)] border border-line bg-white/60 p-2.5 text-sm hover:border-graphite">
                      <span className="size-12 shrink-0 overflow-hidden rounded-md"><ProductImage src={a.accessory.images[0]?.src} alt="" name={a.accessory.name} color={a.accessory.variants[0]?.colorHex} className="size-full" /></span>
                      <span className="leading-tight">{a.accessory.name}<span className="block text-xs text-muted tabular">{formatHuf(gross(a.accessory.variants[0]?.priceNet ?? 0))}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
