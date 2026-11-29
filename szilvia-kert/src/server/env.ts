/**
 * Környezeti beállítások egy helyen (tiszta függvények, tesztelhetők).
 * Nem `server-only`: a middleware is használja.
 */
export type Env = Record<string, string | undefined>;

/** A weboldal kanonikus címe (canonical, sitemap, e-mail-linkek). */
export function siteUrl(env: Env = process.env): string {
  return (env.SITE_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}

/** Keresők csak kifejezett engedéllyel indexelhetik az oldalt (élesítéskor: PUBLIC_INDEXING=true). */
export function isIndexable(env: Env = process.env): boolean {
  return env.PUBLIC_INDEXING === "true";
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
  if (admin && admin.length < 12) issues.push("ADMIN_PASSWORD túl rövid (min. 12 karakter).");
  if (!admin) issues.push("ADMIN_PASSWORD nincs beállítva – az /admin postafiók le van tiltva.");
  if (!/^https:\/\//.test(env.SITE_URL ?? "")) issues.push("SITE_URL nem https:// cím – a canonical és a sitemap hibás lesz.");
  if (storageDriver(env) === "invalid") issues.push("STORAGE_DRIVER érvénytelen (local | s3).");
  if (storageDriver(env) === "s3") for (const k of ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) if (!env[k]) issues.push(`STORAGE_DRIVER=s3, de ${k} hiányzik.`);
  const mail = env.EMAIL_PROVIDER || "log";
  if (mail === "log") issues.push("EMAIL_PROVIDER=log – az új ajánlatkérésekről nem megy e-mail-értesítés (csak az /admin mutatja).");
  if (mail === "brevo") for (const k of ["BREVO_API_KEY", "EMAIL_FROM", "NOTIFY_EMAIL"]) if (!env[k]) issues.push(`EMAIL_PROVIDER=brevo, de ${k} hiányzik.`);
  if (!["log", "brevo"].includes(mail)) issues.push("EMAIL_PROVIDER érvénytelen (log | brevo).");
  return issues;
}
