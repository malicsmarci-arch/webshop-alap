import type { MetadataRoute } from "next";
import { hasGallery } from "@/content/gallery";
import { SERVICES, serviceHref } from "@/content/services";
import { siteUrl } from "@/server/env";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const page = (path: string, priority: number, changeFrequency: "weekly" | "monthly" | "yearly" = "monthly") => ({ url: `${base}${path}`, changeFrequency, priority });
  return [
    page("/", 1, "weekly"),
    page("/szolgaltatasok", 0.9),
    ...SERVICES.map((s) => page(serviceHref(s.slug), 0.8)),
    page("/szolgaltatasi-terulet", 0.8),
    page("/ajanlatkeres", 0.8),
    page("/rolam", 0.6),
    ...(hasGallery() ? [page("/referenciak", 0.7)] : []),
  ];
}
