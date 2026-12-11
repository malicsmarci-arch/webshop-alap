import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

/**
 * A canonical, a sitemap, az Open Graph és a strukturált adatok a BUILD során égnek be a statikus oldalakba.
 * Ezért a build megáll, ha a SITE_URL hiányzik vagy nem alkalmas – különben az éles oldal csendben
 * „http://localhost:3000” canonicalt kapna.
 */
export function assertBuildSiteUrl(env: Record<string, string | undefined>): string {
  const raw = env.SITE_URL?.trim();
  if (!raw) throw new Error("SITE_URL nincs megadva. Éles buildhez kötelező (pl. SITE_URL=https://www.pelda.hu); helyi próbához: SITE_URL=http://localhost:3000.");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`SITE_URL érvénytelen cím: „${raw}”.`);
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !local) throw new Error(`SITE_URL csak https:// lehet (kapott: „${raw}”).`);
  if (env.PUBLIC_INDEXING === "true" && local) throw new Error("PUBLIC_INDEXING=true mellett a SITE_URL nem lehet localhost – a keresők hibás címet indexelnének.");
  return raw.replace(/\/+$/, "");
}

export default function config(phase: string): NextConfig {
  const building = phase === PHASE_PRODUCTION_BUILD;
  const siteUrl = building ? assertBuildSiteUrl(process.env) : (process.env.SITE_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
  return {
    distDir: process.env.NEXT_DIST_DIR ?? ".next",
    output: "standalone",
    // A standalone kimenet gyökere mindig ez a mappa – akkor is, ha egy szülő mappában másik lockfile van.
    outputFileTracingRoot: import.meta.dirname,
    poweredByHeader: false,
    reactStrictMode: true,
    serverExternalPackages: ["sharp"],
    // A buildkori értékek beégetve a szerverkódba is: a futásidejű robots.txt és a figyelmeztetések ehhez igazodnak.
    env: { BUILD_TIME: new Date().toISOString(), BUILD_SITE_URL: siteUrl, BUILD_PUBLIC_INDEXING: process.env.PUBLIC_INDEXING === "true" ? "true" : "false" },
    async redirects() {
      // korábbi címek (az előnézetben már megosztott hivatkozások miatt)
      return [
        { source: "/ajanlatkeres", destination: "/kapcsolat", permanent: true },
        { source: "/rolam", destination: "/rolunk", permanent: true },
        { source: "/szolgaltatasok/kertepites", destination: "/kertepites", permanent: true },
      ];
    },
  };
}
