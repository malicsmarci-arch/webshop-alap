/**
 * Futtatási környezet és telepítési konfiguráció-ellenőrzés (tiszta függvények, unit teszttel).
 *
 * Környezetek (APP_ENV):
 *  - development / test  – helyi fejlesztés, mock szolgáltatók.
 *  - local-demo          – helyi éles build DEMO_MODE=true mellett (pnpm verify, kézi próba). Nem telepíthető.
 *  - staging             – NEM nyilvános tesztkörnyezet (Railway): demóadat, mock integrációk,
 *                          KÖTELEZŐ hozzáférés-védelem, tiltott indexelés, tiltott valódi szolgáltatók.
 *  - production          – jövőbeli éles környezet: mock fizetés / számlázás / dev-outbox, demó seed TILTOTT.
 *
 * Hibás konfigurációval a szerver el sem indul (src/instrumentation.ts), a hozzáférés-kapu
 * pedig zárva marad (src/server/access-gate.ts) – „fail closed”.
 */
export type Env = Record<string, string | undefined>;
export type AppEnv = "development" | "test" | "local-demo" | "staging" | "production";

const EXPLICIT_ENVS = ["development", "test", "staging", "production"] as const;

/** A nyilvánosan ismert (README-ben szereplő) fejlesztői demójelszó – staging/production környezetben tilos. */
export const KNOWN_DEMO_PASSWORD = "Demo-jelszo-2026";

/** Railway minden szolgáltatásnak beinjektálja ezeket – ebből tudjuk, hogy telepített környezetben futunk. */
export function isOnRailway(env: Env = process.env): boolean {
  return Boolean(env.RAILWAY_ENVIRONMENT_NAME || env.RAILWAY_PROJECT_ID || env.RAILWAY_SERVICE_ID);
}

export function appEnv(env: Env = process.env): AppEnv {
  const explicit = env.APP_ENV?.trim();
  if (explicit && (EXPLICIT_ENVS as readonly string[]).includes(explicit)) return explicit as AppEnv;
  if (explicit) return "production"; // ismeretlen érték → a legszigorúbb szabályok (és konfigurációs hiba)
  if (env.NODE_ENV !== "production") return env.NODE_ENV === "test" ? "test" : "development";
  return env.DEMO_MODE === "true" ? "local-demo" : "production";
}

/** Mock szolgáltatók, TESZT rendelések, demófelületek engedélyezettek-e. */
export function isDemoEnv(env: Env = process.env): boolean {
  return appEnv(env) !== "production";
}

const MOCK_PROVIDERS = { PAYMENT_PROVIDER: ["mock", undefined, ""], INVOICING_PROVIDER: ["mock", undefined, ""], EMAIL_PROVIDER: ["dev-outbox", undefined, ""] } as const;
const isMock = (k: keyof typeof MOCK_PROVIDERS, env: Env) => (MOCK_PROVIDERS[k] as readonly (string | undefined)[]).includes(env[k]);

export type AccessMode = "off" | "basic" | "cloudflare-access";

export interface BasicUser {
  user: string;
  password: string;
}

/** STAGING_BASIC_AUTH = "anna:jelszo1,bela:jelszo2" (felhasználónév: betű/szám/._-, jelszó: min. 16 karakter, vessző és szóköz nélkül) */
export function parseBasicAuthUsers(raw: string | undefined): { users: BasicUser[]; errors: string[] } {
  const users: BasicUser[] = [];
  const errors: string[] = [];
  for (const [i, entry] of (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean).entries()) {
    const m = /^([A-Za-z0-9._-]{2,40}):(\S+)$/.exec(entry);
    if (!m) { errors.push(`STAGING_BASIC_AUTH ${i + 1}. bejegyzése nem „felhasználó:jelszó” formátumú.`); continue; }
    const [, user, password] = m;
    if (password.length < 16) errors.push(`STAGING_BASIC_AUTH: „${user}” jelszava túl rövid (min. 16 karakter).`);
    else if (/change-me|password|jelszo/i.test(password) || password === KNOWN_DEMO_PASSWORD) errors.push(`STAGING_BASIC_AUTH: „${user}” jelszava példa- vagy ismert érték.`);
    else users.push({ user, password });
  }
  return { users, errors };
}

export function accessMode(env: Env = process.env): AccessMode | "invalid" {
  const v = (env.STAGING_ACCESS_MODE ?? "").trim();
  if (v === "" || v === "off") return "off";
  if (v === "basic" || v === "cloudflare-access") return v;
  return "invalid";
}

export const CF_TEAM_DOMAIN_RE = /^[a-z0-9][a-z0-9-]{0,62}\.cloudflareaccess\.com$/;

function accessIssues(env: Env): string[] {
  const issues: string[] = [];
  const mode = accessMode(env);
  if (mode === "invalid") issues.push("STAGING_ACCESS_MODE érvénytelen (basic | cloudflare-access | off).");
  if (mode === "basic") {
    const { users, errors } = parseBasicAuthUsers(env.STAGING_BASIC_AUTH);
    issues.push(...errors);
    if (!users.length && !errors.length) issues.push("STAGING_ACCESS_MODE=basic, de STAGING_BASIC_AUTH üres.");
  }
  if (mode === "cloudflare-access") {
    if (!CF_TEAM_DOMAIN_RE.test(env.CF_ACCESS_TEAM_DOMAIN ?? "")) issues.push("CF_ACCESS_TEAM_DOMAIN hiányzik vagy érvénytelen (pl. example.cloudflareaccess.com).");
    if (!/^[a-f0-9]{32,128}$/.test(env.CF_ACCESS_AUD ?? "")) issues.push("CF_ACCESS_AUD hiányzik vagy érvénytelen (az Access alkalmazás „Application Audience (AUD) Tag” értéke).");
  }
  return issues;
}

/**
 * Telepítési konfiguráció hibái (NODE_ENV=production esetén az indulás feltétele).
 * Üres lista = indulhat.
 */
/**
 * Az alkalmazás kanonikus címe (e-mail-linkek, strukturált adatok).
 *  - kifejezett APP_URL mindig elsőbbséget élvez;
 *  - staging (1. fázis, saját domain nélkül): a Railway által generált HTTPS-domain
 *    (`RAILWAY_PUBLIC_DOMAIN`, a Railway injektálja, amint a szolgáltatás kap generált domaint);
 *  - production: KIZÁRÓLAG kifejezett APP_URL (generált Railway-domain nem lehet a kanonikus cím).
 */
export function resolveAppUrl(env: Env = process.env): string | null {
  const explicit = env.APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const generated = env.RAILWAY_PUBLIC_DOMAIN?.trim().toLowerCase();
  if (generated && appEnv(env) !== "production" && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(generated)) return `https://${generated}`;
  return null;
}

/**
 * Élesen használható (integrált és jóváhagyott) valódi szolgáltatók. JELENLEG ÜRES: valódi fizetési,
 * számlázó és e-mail integráció még nincs – ezért production környezet semmilyen telepítési úton
 * nem indulhat el. Új szolgáltató csak az integráció, a tesztek és a szerződés után kerülhet ide.
 */
export const LIVE_PROVIDERS: Record<"PAYMENT_PROVIDER" | "INVOICING_PROVIDER" | "EMAIL_PROVIDER", readonly string[]> = {
  PAYMENT_PROVIDER: [],
  INVOICING_PROVIDER: [],
  EMAIL_PROVIDER: [],
};

/** Az integrált valódi szolgáltatók kötelező beállításai (titkok: csak a platform titokkezelőjében). */
export const PROVIDER_REQUIRED_ENV: Record<string, readonly string[]> = {
  barion: ["BARION_POS_KEY", "BARION_PAYEE"],
  szamlazzhu: ["SZAMLAZZ_AGENT_KEY"],
  brevo: ["BREVO_API_KEY", "EMAIL_FROM"],
};
/** Élesben a szolgáltatói végpont nem írható felül (csak fejlesztésben, hamis szerverhez / sandboxhoz). */
const PROVIDER_ENDPOINT_OVERRIDES = ["BARION_API_BASE", "SZAMLAZZ_API_URL", "BREVO_API_BASE"] as const;

function providerEnvIssues(env: Env): string[] {
  const issues: string[] = [];
  for (const k of Object.keys(MOCK_PROVIDERS) as Array<keyof typeof MOCK_PROVIDERS>) {
    const required = env[k] ? PROVIDER_REQUIRED_ENV[env[k]!] : undefined;
    for (const name of required ?? []) if (!env[name]?.trim()) issues.push(`${k}=${env[k]}: ${name} hiányzik.`);
  }
  for (const name of PROVIDER_ENDPOINT_OVERRIDES) if (env[name]) issues.push(`${name} éles környezetben nem állítható be (a hivatalos végpont rögzített).`);
  return issues;
}

export function deploymentConfigIssues(env: Env = process.env, opts: { liveProviders?: typeof LIVE_PROVIDERS } = {}): string[] {
  const liveProviders = opts.liveProviders ?? LIVE_PROVIDERS;
  const issues: string[] = [];
  const target = appEnv(env);
  const secret = (k: string, min: number) => {
    const v = env[k] ?? "";
    if (v.length < min) issues.push(`${k} hiányzik vagy túl rövid (min. ${min} karakter).`);
    if (/change-me/i.test(v)) issues.push(`${k} a példa (.env.example) értéke – cserélje erős, véletlen titokra.`);
  };
  if (env.APP_ENV && !(EXPLICIT_ENVS as readonly string[]).includes(env.APP_ENV.trim())) issues.push(`APP_ENV ismeretlen érték: „${env.APP_ENV}” (development | test | staging | production).`);
  if (isOnRailway(env) && !env.APP_ENV) issues.push("Railway-környezetben az APP_ENV megadása kötelező (staging vagy production).");
  if (isOnRailway(env) && (target === "development" || target === "test")) issues.push(`APP_ENV=${target} Railway-környezetben nem engedélyezett.`);
  // a Railway-környezet neve és az APP_ENV egyezzen (pl. stagingből másolt változók productionben)
  if (env.RAILWAY_ENVIRONMENT_NAME && env.APP_ENV && env.RAILWAY_ENVIRONMENT_NAME !== env.APP_ENV)
    issues.push(`APP_ENV (${env.APP_ENV}) nem egyezik a Railway-környezet nevével (${env.RAILWAY_ENVIRONMENT_NAME}).`);
  secret("SESSION_SECRET", 32);
  secret("PAYMENT_WEBHOOK_SECRET", 32);
  if (env.SESSION_SECRET && env.SESSION_SECRET === env.PAYMENT_WEBHOOK_SECRET) issues.push("SESSION_SECRET és PAYMENT_WEBHOOK_SECRET nem lehet azonos.");
  // munkatársi kétlépcsős belépés: a TOTP-titkok titkosító kulcsa – telepített környezetben kötelező, önálló titok
  if (target === "staging" || target === "production") {
    secret("MFA_ENCRYPTION_KEY", 32);
    if (env.MFA_ENCRYPTION_KEY && (env.MFA_ENCRYPTION_KEY === env.SESSION_SECRET || env.MFA_ENCRYPTION_KEY === env.PAYMENT_WEBHOOK_SECRET)) issues.push("MFA_ENCRYPTION_KEY nem egyezhet más titokkal.");
  }
  if (!env.DATABASE_URL) issues.push("DATABASE_URL hiányzik.");
  issues.push(...accessIssues(env));
  issues.push(...storageIssues(env));

  if (target === "staging") {
    if (accessMode(env) === "off") issues.push("Staging környezetben kötelező a hozzáférés-védelem: STAGING_ACCESS_MODE=basic vagy cloudflare-access.");
    if (env.PUBLIC_INDEXING === "true") issues.push("Staging környezetben PUBLIC_INDEXING=true tilos (keresők nem indexelhetik).");
    if (!env.APP_URL?.trim() && !env.RAILWAY_PUBLIC_DOMAIN) issues.push("Nincs alkalmazáscím: adjon meg APP_URL-t, vagy generáljon Railway-domaint a szolgáltatásnak (RAILWAY_PUBLIC_DOMAIN).");
    else if (!isHttpsUrl(resolveAppUrl(env) ?? undefined)) issues.push("APP_URL (vagy a generált Railway-domain) staging környezetben érvényes https:// címet igényel.");
    for (const k of Object.keys(MOCK_PROVIDERS) as Array<keyof typeof MOCK_PROVIDERS>)
      if (!isMock(k, env)) issues.push(`${k}=${env[k]}: staging környezetben csak mock/dev-outbox engedélyezett (valódi fizetés, számlázás, e-mail tilos).`);
    if (env.NEXT_PUBLIC_GA4_ID) issues.push("Staging környezetben NEXT_PUBLIC_GA4_ID nem állítható be (nincs valódi mérés tesztforgalomról).");
  }
  if (target === "production") {
    if (env.DEMO_MODE === "true") issues.push("DEMO_MODE=true production környezetben tilos.");
    if (env.ALLOW_DEMO_SEED === "true") issues.push("ALLOW_DEMO_SEED=true production környezetben tilos.");
    if (!isHttpsUrl(env.APP_URL)) issues.push("APP_URL éles környezetben kifejezetten megadott, érvényes https:// címet igényel.");
    else if (/\.up\.railway\.app$/i.test(new URL(env.APP_URL!).hostname)) issues.push("APP_URL éles környezetben nem lehet generált Railway-domain.");
    for (const k of Object.keys(MOCK_PROVIDERS) as Array<keyof typeof MOCK_PROVIDERS>) {
      if (isMock(k, env)) issues.push(`${k}: mock/demó szolgáltató éles környezetben nem engedélyezett – valódi integráció szükséges.`);
      else if (!liveProviders[k].includes(env[k]!)) issues.push(`${k}=${env[k]}: ez a szolgáltató nincs integrálva és jóváhagyva (LIVE_PROVIDERS).`);
    }
    issues.push(...providerEnvIssues(env));
    // kifejezett, kézi élesítési jóváhagyás – ennek hiányában a production semmilyen telepítési úton nem indul
    if (env.PRODUCTION_LAUNCH_APPROVED !== "true") issues.push("PRODUCTION_LAUNCH_APPROVED=true hiányzik – production indulás csak kifejezett élesítési jóváhagyással.");
  }
  return issues;
}

/**
 * Az ütemezett háttérfuttató (outbox cron) konfigurációja. Szűkebb, mint a webé (nincs kapu, munkamenet,
 * tárolás), de a környezetet és a szolgáltatókat ugyanúgy, fail-closed ellenőrzi:
 * - csak telepített környezetben fut (staging | production), és az APP_ENV = a Railway-környezet neve;
 * - stagingben kizárólag mock szolgáltatók; productionben csak jóváhagyott, élesre integrált szolgáltatók
 *   és PRODUCTION_LAUNCH_APPROVED=true mellett;
 * - kell DATABASE_URL és https alkalmazáscím (a levelek linkjeihez).
 */
export function workerConfigIssues(env: Env = process.env, opts: { liveProviders?: typeof LIVE_PROVIDERS } = {}): string[] {
  const liveProviders = opts.liveProviders ?? LIVE_PROVIDERS;
  const issues: string[] = [];
  const target = appEnv(env);
  if (!env.APP_ENV || (target !== "staging" && target !== "production")) issues.push("A háttérfuttató csak telepített környezetben fut: APP_ENV=staging vagy production kötelező.");
  if (env.RAILWAY_ENVIRONMENT_NAME && env.APP_ENV && env.RAILWAY_ENVIRONMENT_NAME !== env.APP_ENV)
    issues.push(`APP_ENV (${env.APP_ENV}) nem egyezik a Railway-környezet nevével (${env.RAILWAY_ENVIRONMENT_NAME}).`);
  if (!env.DATABASE_URL) issues.push("DATABASE_URL hiányzik.");
  if (!isHttpsUrl(resolveAppUrl(env) ?? undefined)) issues.push("Nincs érvényes https alkalmazáscím (APP_URL vagy WEB_PUBLIC_DOMAIN) a levelek linkjeihez.");
  for (const k of Object.keys(MOCK_PROVIDERS) as Array<keyof typeof MOCK_PROVIDERS>) {
    if (target === "staging" && !isMock(k, env)) issues.push(`${k}=${env[k]}: staging környezetben csak mock/dev-outbox engedélyezett.`);
    if (target === "production") {
      if (isMock(k, env)) issues.push(`${k}: mock szolgáltató éles környezetben nem engedélyezett.`);
      else if (!liveProviders[k].includes(env[k]!)) issues.push(`${k}=${env[k]}: ez a szolgáltató nincs integrálva és jóváhagyva (LIVE_PROVIDERS).`);
    }
  }
  if (target === "production") issues.push(...providerEnvIssues(env));
  if (target === "production" && env.PRODUCTION_LAUNCH_APPROVED !== "true") issues.push("PRODUCTION_LAUNCH_APPROVED=true hiányzik – production háttérfutás csak kifejezett élesítési jóváhagyással.");
  return issues;
}

function isHttpsUrl(v: string | undefined): boolean {
  try {
    const u = new URL(v ?? "");
    return u.protocol === "https:" && u.hostname.includes(".");
  } catch {
    return false;
  }
}

/** @deprecated régi név – ugyanaz, mint a deploymentConfigIssues */
export const productionConfigIssues = deploymentConfigIssues;

export type StorageDriver = "local" | "s3";

export function storageDriver(env: Env = process.env): StorageDriver | "invalid" {
  const v = (env.STORAGE_DRIVER ?? "local").trim();
  return v === "local" || v === "s3" ? v : "invalid";
}

function storageIssues(env: Env): string[] {
  const issues: string[] = [];
  const d = storageDriver(env);
  if (d === "invalid") issues.push("STORAGE_DRIVER érvénytelen (local | s3).");
  if (d === "s3") {
    for (const k of ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) if (!env[k]) issues.push(`STORAGE_DRIVER=s3, de ${k} hiányzik.`);
    // http csak helyi (loopback) próba-szerverre – pl. a Docker-füstteszt hamis S3-szervere
    if (env.S3_ENDPOINT && !/^https:\/\//.test(env.S3_ENDPOINT) && !/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/.test(env.S3_ENDPOINT)) issues.push("S3_ENDPOINT csak https:// lehet.");
  }
  // Railway-n a konténer fájlrendszere minden telepítéskor elvész: helyi tároláshoz volume kell.
  if (d === "local" && isOnRailway(env)) {
    const mount = env.RAILWAY_VOLUME_MOUNT_PATH;
    const dir = env.UPLOAD_DIR ?? "";
    if (!mount) issues.push("STORAGE_DRIVER=local Railway-n csak csatolt volume-mal használható (különben a feltöltések elvesznek) – javasolt: STORAGE_DRIVER=s3.");
    else if (!(dir === mount || dir.startsWith(mount.replace(/\/$/, "") + "/"))) issues.push(`UPLOAD_DIR (${dir || "nincs"}) nem a volume-on (${mount}) belül van.`);
  }
  return issues;
}

/** Titok lekérése: élesben kötelező, fejlesztésben determinisztikus fejlesztői érték. */
export function requireSecret(name: string, env: Env = process.env): string {
  const v = env[name];
  if (v && v.length >= 16) return v;
  if (env.NODE_ENV === "production") throw new Error(`${name} nincs beállítva – éles környezetben kötelező.`);
  return `dev-only-${name}`;
}

/** Mock szolgáltató csak demó/fejlesztői/staging módban használható. */
export function assertMockAllowed(kind: string, env: Env = process.env): void {
  if (!isDemoEnv(env)) throw new Error(`A(z) ${kind} mock szolgáltatója éles környezetben tiltott.`);
}

/** Telepített (nyilvános hálózaton elérhető) környezet – itt a nyilvánosan ismert demójelszó tilos. */
export function isDeployedEnv(env: Env = process.env): boolean {
  const t = appEnv(env);
  return t === "staging" || t === "production";
}

/** A demóadatbázis jelölője (Setting tábla) – a környezetek adatbázisainak összekeverése ellen. */
export const DB_ENV_MARKER_KEY = "deployment.dataClass";
export type DataClass = "demo" | "production";

/**
 * Adatbázis ↔ környezet összeférhetőség:
 *  - production alkalmazás NEM futhat demó-jelölésű vagy demófiókot tartalmazó adatbázison;
 *  - staging / demó alkalmazás NEM futhat production-jelölésű adatbázison.
 */
export function dataClassIssue(target: AppEnv, marker: string | null, hasDemoAccounts: boolean): string | null {
  if (target === "production") {
    if (marker === "demo") return "Az adatbázis DEMÓ jelölésű – production alkalmazás nem indulhat rajta.";
    if (hasDemoAccounts) return "Az adatbázis demófiókokat tartalmaz – production alkalmazás nem indulhat rajta.";
    return null;
  }
  if (marker === "production") return `Az adatbázis PRODUCTION jelölésű – ${target} alkalmazás nem csatlakozhat hozzá (valódi ügyféladat!).`;
  return null;
}

/**
 * Demó seed szabályai:
 *  - production: SOHA.
 *  - NODE_ENV=production (staging, local-demo): csak ALLOW_DEMO_SEED=true és saját, erős
 *    DEMO_ACCOUNT_PASSWORD mellett (a nyilvánosan ismert fejlesztői jelszó tilos).
 *  - fejlesztés/teszt: DEMO_ACCOUNT_PASSWORD vagy a fejlesztői alapértelmezés.
 */
export function demoSeedPolicy(env: Env = process.env): { allowed: true; password: string; customPassword: boolean } | { allowed: false; reason: string } {
  const target = appEnv(env);
  if (target === "production") return { allowed: false, reason: "Demó seed production környezetben tiltott." };
  const custom = env.DEMO_ACCOUNT_PASSWORD;
  if (env.NODE_ENV === "production") {
    if (env.ALLOW_DEMO_SEED !== "true") return { allowed: false, reason: "Demó seed éles buildben csak ALLOW_DEMO_SEED=true mellett futhat." };
    if (!custom || custom.length < 16) return { allowed: false, reason: "DEMO_ACCOUNT_PASSWORD kötelező (min. 16 karakter) – a demófiókok nem kaphatják a nyilvánosan ismert jelszót." };
  }
  if (custom && (custom === KNOWN_DEMO_PASSWORD || /change-me/i.test(custom))) return { allowed: false, reason: "DEMO_ACCOUNT_PASSWORD nem lehet a nyilvánosan ismert vagy a példa-jelszó." };
  return { allowed: true, password: custom || KNOWN_DEMO_PASSWORD, customPassword: Boolean(custom) };
}
