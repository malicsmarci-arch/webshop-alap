/**
 * Környezeti beállítások egy helyen (tiszta függvények, tesztelhetők).
 * Nem `server-only`: a middleware is használja.
 */
export type Env = Record<string, string | undefined>;

/** A buildkor beégetett cím (next.config.ts). Tesztben és a buildtől független kódban nincs értéke. */
const BUILD_SITE_URL = process.env.BUILD_SITE_URL || undefined;
const BUILD_PUBLIC_INDEXING = process.env.BUILD_PUBLIC_INDEXING || undefined;

/**
 * A weboldal kanonikus címe (canonical, sitemap, robots.txt, e-mail-linkek).
 * Éles buildben MINDIG a buildkor beégetett érték: a statikus oldalak canonicalja ezzel készült,
 * a futásidőben számolt robots.txt és sitemap-hivatkozás nem térhet el tőle.
 */
export function siteUrl(env: Env = process.env): string {
  const built = env === process.env ? BUILD_SITE_URL : env.BUILD_SITE_URL;
  return (built || env.SITE_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}

const isPublicHttps = (url: string) => /^https:\/\//.test(url) && !/^https:\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(url);

/**
 * Keresők csak kifejezett engedéllyel indexelhetik az oldalt (élesítéskor: PUBLIC_INDEXING=true),
 * és csak akkor, ha a beégetett cím valódi https:// domain – hibás canonicallal nem engedünk indexelni.
 */
export function isIndexable(env: Env = process.env): boolean {
  return env.PUBLIC_INDEXING === "true" && isPublicHttps(siteUrl(env));
}

/**
 * Az ajánlatkérések megőrzési ideje hónapban (QUOTE_RETENTION_MONTHS, 1–120). Beállítás nélkül `null`:
 * ekkor NINCS automatikus törlés – az értéket az adatkezelő (Szilvia) határozza meg, alapértéket nem találunk ki.
 */
export function retentionMonths(env: Env = process.env): number | null {
  const raw = env.QUOTE_RETENTION_MONTHS?.trim();
  if (!raw || !/^\d{1,3}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 && n <= 120 ? n : null;
}

export type StorageDriver = "local" | "s3";
export function storageDriver(env: Env = process.env): StorageDriver | "invalid" {
  const v = (env.STORAGE_DRIVER ?? "local").trim();
  return v === "local" || v === "s3" ? v : "invalid";
}

/** Hibás éles konfiguráció listája – a szerver indulásakor naplózzuk (src/instrumentation.ts). */
export function configIssues(env: Env = process.env): string[] {
  const issues: string[] = [];
  if (!env.DATABASE_URL) issues.push("DATABASE_URL hiányzik – az ajánlatkérés nem menthető.");
  const secret = env.SESSION_SECRET ?? "";
  if (secret.length < 32 || /change-me/i.test(secret)) issues.push("SESSION_SECRET hiányzik, túl rövid (min. 32) vagy példaérték.");
  const admin = env.ADMIN_PASSWORD ?? "";
  const adminHash = env.ADMIN_PASSWORD_HASH ?? "";
  if (adminHash && !/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(adminHash)) issues.push("ADMIN_PASSWORD_HASH formátuma érvénytelen (előállítás: pnpm admin:hash).");
  if (!adminHash && admin && admin.length < 12) issues.push("ADMIN_PASSWORD túl rövid (min. 12 karakter).");
  if (!adminHash && !admin) issues.push("Nincs admin jelszó beállítva (ADMIN_PASSWORD_HASH vagy ADMIN_PASSWORD) – az /admin postafiók le van tiltva.");
  if (env.QUOTE_RETENTION_MONTHS && retentionMonths(env) === null) issues.push("QUOTE_RETENTION_MONTHS érvénytelen (1–120 közötti egész szám).");
  if (!env.QUOTE_RETENTION_MONTHS) issues.push("QUOTE_RETENTION_MONTHS nincs beállítva – az ajánlatkérések nem törlődnek automatikusan, és az adatkezelési tájékoztatóból hiányzik a megőrzési idő.");
  const built = env === process.env ? BUILD_SITE_URL : env.BUILD_SITE_URL;
  const builtIndexing = env === process.env ? BUILD_PUBLIC_INDEXING : env.BUILD_PUBLIC_INDEXING;
  if (!isPublicHttps(siteUrl(env))) issues.push(`A weboldal címe (${siteUrl(env)}) nem nyilvános https:// cím – a canonical és a sitemap hibás; az indexelés ezért tiltva marad.`);
  if (built && env.SITE_URL && env.SITE_URL.trim().replace(/\/+$/, "") !== built) issues.push(`A futásidejű SITE_URL (${env.SITE_URL}) eltér a buildkor beégetettől (${built}). Az oldalak a buildkori címet használják – építse újra a képet a helyes SITE_URL-lel.`);
  if (builtIndexing && (env.PUBLIC_INDEXING === "true") !== (builtIndexing === "true")) issues.push(`A PUBLIC_INDEXING futásidejű értéke eltér a buildkoritól (${builtIndexing}). Az indexelés bekapcsolásához a buildnél ÉS futásidőben is PUBLIC_INDEXING=true kell.`);
  if (env.TRUSTED_PROXY_HOPS !== undefined && !/^[1-5]$/.test(env.TRUSTED_PROXY_HOPS)) issues.push("TRUSTED_PROXY_HOPS érvénytelen (1–5 közötti egész szám; az alkalmazás előtti megbízható proxyk száma).");
  if (storageDriver(env) === "invalid") issues.push("STORAGE_DRIVER érvénytelen (local | s3).");
  if (storageDriver(env) === "s3") for (const k of ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) if (!env[k]) issues.push(`STORAGE_DRIVER=s3, de ${k} hiányzik.`);
  const mail = env.EMAIL_PROVIDER || "log";
  if (mail === "log") issues.push("EMAIL_PROVIDER=log – az új ajánlatkérésekről nem megy e-mail-értesítés (csak az /admin mutatja).");
  if (mail === "brevo") for (const k of ["BREVO_API_KEY", "EMAIL_FROM", "NOTIFY_EMAIL"]) if (!env[k]) issues.push(`EMAIL_PROVIDER=brevo, de ${k} hiányzik.`);
  if (!["log", "brevo"].includes(mail)) issues.push("EMAIL_PROVIDER érvénytelen (log | brevo).");
  return issues;
}
