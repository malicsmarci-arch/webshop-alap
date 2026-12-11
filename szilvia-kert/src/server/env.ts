/**
 * Környezeti beállítások egy helyen (tiszta függvények, tesztelhetők).
 * Nem `server-only`: a middleware is használja.
 */
export type Env = Record<string, string | undefined>;

/** A buildkor beégetett cím (next.config.ts). Tesztben nincs értéke. */
const BUILD_SITE_URL = process.env.BUILD_SITE_URL || undefined;
const BUILD_PUBLIC_INDEXING = process.env.BUILD_PUBLIC_INDEXING || undefined;

/**
 * A weboldal kanonikus címe (canonical, sitemap, robots.txt). Éles buildben MINDIG a buildkor beégetett érték:
 * a statikus oldalak canonicalja ezzel készült, a futásidőben számolt robots.txt nem térhet el tőle.
 */
export function siteUrl(env: Env = process.env): string {
  const built = env === process.env ? BUILD_SITE_URL : env.BUILD_SITE_URL;
  return (built || env.SITE_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}

const isPublicHttps = (url: string) => /^https:\/\//.test(url) && !/^https:\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(url);

/** Keresők csak kifejezett engedéllyel (PUBLIC_INDEXING=true) és valódi https:// címmel indexelhetik az oldalt. */
export function isIndexable(env: Env = process.env): boolean {
  return env.PUBLIC_INDEXING === "true" && isPublicHttps(siteUrl(env));
}

/** Figyelmeztetések az éles konfigurációhoz – a szerver indulásakor naplózzuk (src/instrumentation.ts). */
export function configIssues(env: Env = process.env): string[] {
  const issues: string[] = [];
  const built = env === process.env ? BUILD_SITE_URL : env.BUILD_SITE_URL;
  const builtIndexing = env === process.env ? BUILD_PUBLIC_INDEXING : env.BUILD_PUBLIC_INDEXING;
  if (!isPublicHttps(siteUrl(env))) issues.push(`A weboldal címe (${siteUrl(env)}) nem nyilvános https:// cím – a canonical és a sitemap hibás; az indexelés ezért tiltva marad.`);
  if (built && env.SITE_URL && env.SITE_URL.trim().replace(/\/+$/, "") !== built) issues.push(`A futásidejű SITE_URL (${env.SITE_URL}) eltér a buildkor beégetettől (${built}). Az oldalak a buildkori címet használják – építse újra a képet a helyes SITE_URL-lel.`);
  if (builtIndexing && (env.PUBLIC_INDEXING === "true") !== (builtIndexing === "true")) issues.push(`A PUBLIC_INDEXING futásidejű értéke eltér a buildkoritól (${builtIndexing}). Az indexelés bekapcsolásához a buildnél ÉS futásidőben is PUBLIC_INDEXING=true kell.`);
  return issues;
}
