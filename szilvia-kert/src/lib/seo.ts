import type { Metadata } from "next";
import { SITE } from "@/config/site";
import { AREAS } from "@/content/areas";
import { SERVICES, serviceHref, type Service } from "@/content/services";
import { siteUrl } from "@/server/env";

/** Egységes oldal-metaadat: cím, leírás, canonical, Open Graph. */
export function pageMeta(opts: { title: string; description: string; path: string; noindex?: boolean; absoluteTitle?: boolean }): Metadata {
  return {
    title: opts.absoluteTitle ? { absolute: opts.title } : opts.title,
    description: opts.description,
    alternates: { canonical: opts.path },
    // FONTOS: `robots: undefined` felülírná a gyökér-layout beállítását – a kulcs csak akkor szerepelhet, ha tiltunk.
    ...(opts.noindex ? { robots: { index: false, follow: false } } : {}),
    openGraph: { title: opts.title, description: opts.description, url: opts.path, type: "website", locale: "hu_HU", siteName: SITE.name },
    twitter: { card: "summary_large_image", title: opts.title, description: opts.description },
  };
}

const abs = (path: string) => `${siteUrl()}${path}`;
const BUSINESS_ID = () => abs("/#vallalkozas");

/** LocalBusiness: csak valós, megadott adat kerül bele (telefonszám, e-mail csak ha be van állítva). */
export function localBusinessSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": BUSINESS_ID(),
    name: SITE.name,
    description: "Kertgondozás, fűnyírás, sövényvágás, gyommentesítés, kerti takarítás és rendszeres kertfenntartás Keszthelyen és a Balaton nyugati térségében.",
    url: abs("/"),
    image: abs("/og.png"),
    ...(SITE.phone ? { telephone: SITE.phone } : {}),
    ...(SITE.email ? { email: SITE.email } : {}),
    address: { "@type": "PostalAddress", addressLocality: SITE.baseTown, addressRegion: "Zala", addressCountry: "HU" },
    areaServed: AREAS.map((a) => ({ "@type": "City", name: a.name })),
    knowsLanguage: "hu",
    ...(Object.values(SITE.social).some(Boolean) ? { sameAs: Object.values(SITE.social).filter(Boolean) } : {}),
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "Kertészeti szolgáltatások",
      itemListElement: SERVICES.map((s) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: s.name, url: abs(serviceHref(s.slug)) } })),
    },
  };
}

export function websiteSchema() {
  return { "@context": "https://schema.org", "@type": "WebSite", "@id": abs("/#weboldal"), url: abs("/"), name: SITE.name, inLanguage: "hu", publisher: { "@id": BUSINESS_ID() } };
}

export function serviceSchema(s: Service) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: s.name,
    serviceType: s.name,
    description: s.metaDescription,
    url: abs(serviceHref(s.slug)),
    provider: { "@id": BUSINESS_ID() },
    areaServed: AREAS.map((a) => ({ "@type": "City", name: a.name })),
    hasOfferCatalog: { "@type": "OfferCatalog", name: s.name, itemListElement: s.included.map((i) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: i.title } })) },
  };
}

export function faqSchema(items: { q: string; a: string }[]) {
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })) };
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: abs(it.path) })) };
}
