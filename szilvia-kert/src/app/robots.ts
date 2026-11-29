import type { MetadataRoute } from "next";
import { isIndexable, siteUrl } from "@/server/env";

export const dynamic = "force-dynamic";

/**
 * Amíg az oldal nem indexelhető, a tiltást a `noindex` fejléc és meta-címke végzi – NEM a robots.txt.
 * Ha itt `Disallow: /` állna, a keresőrobot el sem olvasná az oldalakat, így a `noindex` jelzést sem látná,
 * és a külső hivatkozásból ismert címek tartalom nélkül bekerülhetnének az indexbe.
 * A sitemapet csak indexelhető állapotban hirdetjük.
 */
export default function robots(): MetadataRoute.Robots {
  const rules = [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] }];
  return isIndexable() ? { rules, sitemap: `${siteUrl()}/sitemap.xml`, host: siteUrl() } : { rules };
}
