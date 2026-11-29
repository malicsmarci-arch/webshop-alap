import type { MetadataRoute } from "next";
import { isIndexable, siteUrl } from "@/server/env";

export const dynamic = "force-dynamic";

/** Amíg PUBLIC_INDEXING nem "true", a teljes oldal tiltva van a keresők elől. */
export default function robots(): MetadataRoute.Robots {
  if (!isIndexable()) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] }], sitemap: `${siteUrl()}/sitemap.xml`, host: siteUrl() };
}
