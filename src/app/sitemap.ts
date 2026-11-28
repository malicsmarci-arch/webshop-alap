import type { MetadataRoute } from "next";
import { db } from "@/server/db";
import { APP_URL } from "@/config/brand";

export const dynamic = "force-dynamic";

/** XML sitemap: csak indexelendő, publikus, aktív oldalak (keresés, kosár, fiók nem). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, pages] = await Promise.all([
    db.product.findMany({ where: { status: "ACTIVE" }, select: { slug: true, updatedAt: true } }),
    db.category.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    db.contentPage.findMany({ where: { isPublished: true }, select: { slug: true, type: true, updatedAt: true } }),
  ]);
  const overrides = await db.seoOverride.findMany({ where: { noindex: true }, select: { path: true } });
  const noindex = new Set(overrides.map((o) => o.path));
  const urls: MetadataRoute.Sitemap = [
    { url: `${APP_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${APP_URL}/termekek`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${APP_URL}/tervezo`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${APP_URL}/kivitelezes`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${APP_URL}/partnereknek`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${APP_URL}/utmutatok`, changeFrequency: "weekly", priority: 0.7 },
    ...categories.map((c) => ({ url: `${APP_URL}/termekek/${c.slug}`, lastModified: c.updatedAt, priority: 0.8 })),
    ...products.map((p) => ({ url: `${APP_URL}/termek/${p.slug}`, lastModified: p.updatedAt, priority: 0.7 })),
    ...pages.map((p) => ({ url: `${APP_URL}/${p.type === "PAGE" ? "info" : "utmutatok"}/${p.slug}`, lastModified: p.updatedAt, priority: p.type === "PAGE" ? 0.3 : 0.6 })),
  ];
  return urls.filter((u) => !noindex.has(u.url.replace(APP_URL, "") || "/"));
}
