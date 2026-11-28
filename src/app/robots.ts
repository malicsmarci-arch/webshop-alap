import type { MetadataRoute } from "next";
import { APP_URL, PUBLIC_INDEXING } from "@/config/brand";

/** Amíg az indexelés nincs kifejezetten engedélyezve (PUBLIC_INDEXING=true), minden tiltva. */
export default function robots(): MetadataRoute.Robots {
  if (!PUBLIC_INDEXING) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/partner", "/fiokom", "/kosar", "/penztar", "/rendeles", "/fizetes", "/api", "/terv/", "/ajanlat/", "/kereses", "/arculat"] }],
    sitemap: `${APP_URL}/sitemap.xml`,
    host: APP_URL,
  };
}
