import { describe, expect, it } from "vitest";
import { accessMode, appEnv, dataClassIssue, demoSeedPolicy, deploymentConfigIssues, isDemoEnv, KNOWN_DEMO_PASSWORD, LIVE_PROVIDERS, parseBasicAuthUsers, resolveAppUrl, workerConfigIssues } from "./runtime";
import { contentSecurityPolicy, securityHeaders } from "./security-headers";

const s1 = "a".repeat(48);
const s2 = "b".repeat(48);
const staging = {
  NODE_ENV: "production",
  APP_ENV: "staging",
  DATABASE_URL: "postgresql://u@postgres.railway.internal:5432/railway",
  APP_URL: "https://staging.example.hu",
  SESSION_SECRET: s1,
  PAYMENT_WEBHOOK_SECRET: s2,
  MFA_ENCRYPTION_KEY: "m".repeat(48),
  STAGING_ACCESS_MODE: "basic",
  STAGING_BASIC_AUTH: "anna:Q8v2-kX9p-Lm4t-Zr7w",
  STORAGE_DRIVER: "s3",
  S3_ENDPOINT: "https://storage.example.test",
  S3_BUCKET: "webshop-staging-uploads",
  S3_ACCESS_KEY_ID: "AKIA-test",
  S3_SECRET_ACCESS_KEY: "secret-test",
  RAILWAY_ENVIRONMENT_NAME: "staging",
};
const production = {
  ...staging,
  APP_ENV: "production",
  APP_URL: "https://example.hu",
  STAGING_ACCESS_MODE: "",
  STAGING_BASIC_AUTH: "",
  PAYMENT_PROVIDER: "barion",
  INVOICING_PROVIDER: "szamlazzhu",
  EMAIL_PROVIDER: "postmark",
  RAILWAY_ENVIRONMENT_NAME: "production",
  // tesztértékek (nem valódi kulcsok): a valódi szolgáltatók élesen kötelező beállításai
  BARION_POS_KEY: "0b5fe3b7-7f43-4cf2-9b1a-6c0f1f0d2a11", BARION_PAYEE: "penztar@example.test", SZAMLAZZ_AGENT_KEY: "fake-agent-key-0123456789",
};
const joined = (e: Record<string, string | undefined>) => deploymentConfigIssues(e).join(" | ");

describe("környezet (APP_ENV)", () => {
  it("kifejezett és kikövetkeztetett környezetek", () => {
    expect(appEnv({ NODE_ENV: "development" })).toBe("development");
    expect(appEnv({ NODE_ENV: "test" })).toBe("test");
    expect(appEnv({ NODE_ENV: "production", DEMO_MODE: "true" })).toBe("local-demo");
    expect(appEnv({ NODE_ENV: "production" })).toBe("production");
    expect(appEnv({ NODE_ENV: "production", APP_ENV: "staging" })).toBe("staging");
    expect(appEnv({ NODE_ENV: "production", APP_ENV: "valami" })).toBe("production"); // ismeretlen → legszigorúbb
  });
  it("staging demó (mock engedélyezett), production nem – akkor sem, ha DEMO_MODE=true", () => {
    expect(isDemoEnv(staging)).toBe(true);
    expect(isDemoEnv({ ...production, DEMO_MODE: "true" })).toBe(false);
  });
});

describe("staging konfiguráció", () => {
  it("helyes staging konfiguráció: nincs hiba", () => expect(deploymentConfigIssues(staging)).toEqual([]));
  it("hozzáférés-védelem nélkül nem indul", () => {
    expect(joined({ ...staging, STAGING_ACCESS_MODE: "off" })).toMatch(/kötelező a hozzáférés-védelem/);
    expect(joined({ ...staging, STAGING_ACCESS_MODE: undefined })).toMatch(/kötelező a hozzáférés-védelem/);
    expect(joined({ ...staging, STAGING_ACCESS_MODE: "nyitott" })).toMatch(/érvénytelen/);
  });
  it("hiányzó / gyenge / példa / azonos titkok", () => {
    expect(joined({ ...staging, SESSION_SECRET: undefined })).toMatch(/SESSION_SECRET hiányzik/);
    // munkatársi 2FA: a TOTP-titkok kulcsa kötelező, és nem lehet egy másik titok
    expect(joined({ ...staging, MFA_ENCRYPTION_KEY: undefined })).toMatch(/MFA_ENCRYPTION_KEY hiányzik/);
    expect(joined({ ...staging, MFA_ENCRYPTION_KEY: s1 })).toMatch(/MFA_ENCRYPTION_KEY nem egyezhet/);
    expect(joined({ ...staging, SESSION_SECRET: "rovid" })).toMatch(/SESSION_SECRET hiányzik vagy túl rövid/);
    expect(joined({ ...staging, PAYMENT_WEBHOOK_SECRET: "change-me-dev-webhook-secret-xxxxxxxxxxxx" })).toMatch(/példa/);
    expect(joined({ ...staging, PAYMENT_WEBHOOK_SECRET: s1 })).toMatch(/nem lehet azonos/);
    expect(joined({ ...staging, DATABASE_URL: undefined })).toMatch(/DATABASE_URL/);
  });
  it("valódi fizetés, számlázás, e-mail, mérés és indexelés stagingben tilos", () => {
    expect(joined({ ...staging, PAYMENT_PROVIDER: "barion" })).toMatch(/PAYMENT_PROVIDER=barion/);
    expect(joined({ ...staging, INVOICING_PROVIDER: "szamlazzhu" })).toMatch(/INVOICING_PROVIDER/);
    expect(joined({ ...staging, EMAIL_PROVIDER: "postmark" })).toMatch(/EMAIL_PROVIDER/);
    expect(joined({ ...staging, NEXT_PUBLIC_GA4_ID: "G-XXXX" })).toMatch(/GA4/);
    expect(joined({ ...staging, PUBLIC_INDEXING: "true" })).toMatch(/PUBLIC_INDEXING/);
    expect(joined({ ...staging, APP_URL: "http://x.up.railway.app" })).toMatch(/https/);
  });
  it("1. fázis: APP_URL nélkül a Railway által generált HTTPS-domain a kanonikus cím", () => {
    const phase1 = { ...staging, APP_URL: undefined, RAILWAY_PUBLIC_DOMAIN: "webshop-web-staging.up.railway.app" };
    expect(deploymentConfigIssues(phase1)).toEqual([]);
    expect(resolveAppUrl(phase1)).toBe("https://webshop-web-staging.up.railway.app");
    expect(resolveAppUrl({ ...phase1, APP_URL: "https://staging.example.hu/" })).toBe("https://staging.example.hu"); // kifejezett érték elsőbbsége
    expect(joined({ ...staging, APP_URL: undefined })).toMatch(/Nincs alkalmazáscím/);
    expect(resolveAppUrl({ ...phase1, RAILWAY_PUBLIC_DOMAIN: "rossz domain!" })).toBeNull();
    expect(resolveAppUrl({ NODE_ENV: "production", APP_ENV: "production", RAILWAY_PUBLIC_DOMAIN: "x.up.railway.app" })).toBeNull();
  });
  it("Railway-környezet neve ≠ APP_ENV → nem indul (szinkronizált/másolt konfiguráció)", () => {
    expect(joined({ ...staging, RAILWAY_ENVIRONMENT_NAME: "production" })).toMatch(/nem egyezik a Railway-környezet nevével/);
    expect(joined({ ...staging, RAILWAY_ENVIRONMENT_NAME: "webshop-pr-12" })).toMatch(/nem egyezik/);
  });
  it("Railway-n kötelező az APP_ENV, development/test tilos", () => {
    expect(joined({ ...staging, APP_ENV: undefined, DEMO_MODE: "true" })).toMatch(/APP_ENV megadása kötelező/);
    expect(joined({ ...staging, APP_ENV: "development" })).toMatch(/nem engedélyezett/);
    expect(joined({ ...staging, APP_ENV: "prod" })).toMatch(/ismeretlen/);
  });
  it("tárolás: s3 hiányos adatokkal, helyi tárolás volume nélkül Railway-n", () => {
    expect(joined({ ...staging, S3_BUCKET: undefined })).toMatch(/S3_BUCKET hiányzik/);
    expect(joined({ ...staging, S3_ENDPOINT: "http://storage.example.test" })).toMatch(/https/);
    expect(joined({ ...staging, S3_ENDPOINT: "http://127.0.0.1.example.test:9000" })).toMatch(/https/);
    expect(deploymentConfigIssues({ ...staging, S3_ENDPOINT: "http://127.0.0.1:3291" })).toEqual([]); // csak helyi próba
    expect(joined({ ...staging, STORAGE_DRIVER: "local" })).toMatch(/volume/);
    expect(joined({ ...staging, STORAGE_DRIVER: "local", RAILWAY_VOLUME_MOUNT_PATH: "/data", UPLOAD_DIR: "/app/storage" })).toMatch(/nem a volume-on/);
    expect(deploymentConfigIssues({ ...staging, STORAGE_DRIVER: "local", RAILWAY_VOLUME_MOUNT_PATH: "/data", UPLOAD_DIR: "/data/uploads" })).toEqual([]);
    expect(joined({ ...staging, STORAGE_DRIVER: "ftp" })).toMatch(/STORAGE_DRIVER érvénytelen/);
  });
  it("Cloudflare Access mód: csapat-domain és AUD kötelező", () => {
    const cf = { ...staging, STAGING_ACCESS_MODE: "cloudflare-access", STAGING_BASIC_AUTH: "" };
    expect(joined(cf)).toMatch(/CF_ACCESS_TEAM_DOMAIN/);
    expect(joined({ ...cf, CF_ACCESS_TEAM_DOMAIN: "example.cloudflareaccess.com" })).toMatch(/CF_ACCESS_AUD/);
    expect(deploymentConfigIssues({ ...cf, CF_ACCESS_TEAM_DOMAIN: "example.cloudflareaccess.com", CF_ACCESS_AUD: "f".repeat(64) })).toEqual([]);
    expect(joined({ ...cf, CF_ACCESS_TEAM_DOMAIN: "evil.example.com", CF_ACCESS_AUD: "f".repeat(64) })).toMatch(/CF_ACCESS_TEAM_DOMAIN/);
  });
});

const integrated = { PAYMENT_PROVIDER: ["barion"], INVOICING_PROVIDER: ["szamlazzhu"], EMAIL_PROVIDER: ["postmark"] };
describe("production konfiguráció (jövőbeli)", () => {
  it("JELENLEG semmilyen konfigurációval nem indulhat: nincs integrált valódi szolgáltató és nincs élesítési jóváhagyás", () => {
    expect(Object.values(LIVE_PROVIDERS).every((l) => l.length === 0)).toBe(true);
    const issues = joined({ ...production, PRODUCTION_LAUNCH_APPROVED: "true" });
    expect(issues).toMatch(/PAYMENT_PROVIDER=barion: ez a szolgáltató nincs integrálva/);
    expect(joined(production)).toMatch(/PRODUCTION_LAUNCH_APPROVED=true hiányzik/);
  });
  it("valódi szolgáltató élesen: a kötelező kulcsok hiánya és a végpont-felülírás hiba", () => {
    const real = { ...production, PRODUCTION_LAUNCH_APPROVED: "true", EMAIL_PROVIDER: "brevo", BARION_POS_KEY: "", SZAMLAZZ_AGENT_KEY: undefined };
    const live = { ...integrated, EMAIL_PROVIDER: ["brevo"] };
    const issues = deploymentConfigIssues({ ...real, BARION_API_BASE: "http://127.0.0.1:9" }, { liveProviders: live }).join(" | ");
    expect(issues).toMatch(/BARION_POS_KEY hiányzik/);
    expect(issues).toMatch(/SZAMLAZZ_AGENT_KEY hiányzik/);
    expect(issues).toMatch(/BREVO_API_KEY hiányzik/);
    expect(issues).toMatch(/EMAIL_FROM hiányzik/);
    expect(issues).toMatch(/BARION_API_BASE éles környezetben nem állítható be/);
    expect(issues).not.toMatch(/BARION_PAYEE/);
  });
  it("jövőbeli integrált szolgáltatókkal ÉS kifejezett jóváhagyással rendben", () => {
    expect(deploymentConfigIssues({ ...production, PRODUCTION_LAUNCH_APPROVED: "true" }, { liveProviders: integrated })).toEqual([]);
    expect(deploymentConfigIssues(production, { liveProviders: integrated }).join(" ")).toMatch(/PRODUCTION_LAUNCH_APPROVED/);
  });
  it("production kanonikus címe nem lehet generált Railway-domain, és nem vezethető le belőle", () => {
    const p = { ...production, PRODUCTION_LAUNCH_APPROVED: "true" };
    expect(deploymentConfigIssues({ ...p, APP_URL: "https://webshop-web-production.up.railway.app" }, { liveProviders: integrated }).join(" ")).toMatch(/generált Railway-domain/);
    expect(deploymentConfigIssues({ ...p, APP_URL: undefined, RAILWAY_PUBLIC_DOMAIN: "webshop-web-production.up.railway.app" }, { liveProviders: integrated }).join(" ")).toMatch(/APP_URL éles környezetben/);
  });
  it("DEMO_MODE, demó seed engedély, mock szolgáltató tilos", () => {
    expect(joined({ ...production, DEMO_MODE: "true" })).toMatch(/DEMO_MODE=true production/);
    expect(joined({ ...production, ALLOW_DEMO_SEED: "true" })).toMatch(/ALLOW_DEMO_SEED/);
    expect(joined({ ...production, PAYMENT_PROVIDER: "mock" })).toMatch(/PAYMENT_PROVIDER: mock/);
  });
});

describe("Basic Auth felhasználólista", () => {
  it("formátum, minimális hossz, ismert jelszó", () => {
    expect(parseBasicAuthUsers("anna:Q8v2-kX9p-Lm4t-Zr7w,bela:Zz9-yy8-xx7-ww6-vv5").users.map((u) => u.user)).toEqual(["anna", "bela"]);
    expect(parseBasicAuthUsers("anna:rovid").errors[0]).toMatch(/túl rövid/);
    expect(parseBasicAuthUsers(`anna:${KNOWN_DEMO_PASSWORD}xxxxxxxx`).errors[0]).toMatch(/ismert|példa/);
    expect(parseBasicAuthUsers("csak-nev").errors[0]).toMatch(/formátum/);
    expect(accessMode({ STAGING_ACCESS_MODE: "basic" })).toBe("basic");
  });
});

describe("demó seed szabályai", () => {
  it("production: soha; staging: engedéllyel és saját jelszóval; fejlesztés: alapértelmezés", () => {
    expect(demoSeedPolicy(production).allowed).toBe(false);
    expect(demoSeedPolicy(staging).allowed).toBe(false); // nincs ALLOW_DEMO_SEED
    expect(demoSeedPolicy({ ...staging, ALLOW_DEMO_SEED: "true" }).allowed).toBe(false); // nincs saját jelszó
    expect(demoSeedPolicy({ ...staging, ALLOW_DEMO_SEED: "true", DEMO_ACCOUNT_PASSWORD: KNOWN_DEMO_PASSWORD }).allowed).toBe(false);
    const ok = demoSeedPolicy({ ...staging, ALLOW_DEMO_SEED: "true", DEMO_ACCOUNT_PASSWORD: "Sajat-Eros-Jelszo-2026!" });
    expect(ok.allowed && ok.password).toBe("Sajat-Eros-Jelszo-2026!");
    const dev = demoSeedPolicy({ NODE_ENV: "development" });
    expect(dev.allowed && dev.password).toBe(KNOWN_DEMO_PASSWORD);
  });
});

describe("adatbázis ↔ környezet", () => {
  it("production nem fut demóadatbázison, staging nem fut production adatbázison", () => {
    expect(dataClassIssue("production", "demo", false)).toMatch(/DEMÓ/);
    expect(dataClassIssue("production", null, true)).toMatch(/demófiók/);
    expect(dataClassIssue("production", "production", false)).toBeNull();
    expect(dataClassIssue("staging", "production", false)).toMatch(/PRODUCTION/);
    expect(dataClassIssue("staging", "demo", true)).toBeNull();
  });
});

describe("biztonsági fejlécek és CSP", () => {
  it("éles CSP: nincs unsafe-eval, nincs külső forrás, object-src none", () => {
    const csp = contentSecurityPolicy(staging);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/https:\/\//);
  });
  it("GA csak productionben és csak beállított azonosítóval", () => {
    expect(contentSecurityPolicy({ ...production, NEXT_PUBLIC_GA4_ID: "G-1" })).toContain("googletagmanager");
    expect(contentSecurityPolicy({ ...staging, NEXT_PUBLIC_GA4_ID: "G-1" })).not.toContain("googletagmanager");
  });
  it("fejlesztésben unsafe-eval (HMR) engedélyezett, élesben nem", () => {
    expect(contentSecurityPolicy({ NODE_ENV: "development" })).toContain("'unsafe-eval'");
  });
  it("noindex mindenhol, kivéve kifejezetten engedélyezett production; staging no-store", () => {
    expect(securityHeaders(staging)["X-Robots-Tag"]).toMatch(/noindex/);
    expect(securityHeaders({ ...staging, PUBLIC_INDEXING: "true" })["X-Robots-Tag"]).toMatch(/noindex/);
    expect(securityHeaders({ ...production, PUBLIC_INDEXING: "true" })["X-Robots-Tag"]).toBeUndefined();
    expect(securityHeaders(staging)["Cache-Control"]).toMatch(/no-store/);
    expect(securityHeaders(staging)["Strict-Transport-Security"]).toMatch(/max-age/);
  });
});

describe("ütemezett háttérfuttató (outbox cron) – indulási szabályok", () => {
  const ok = { APP_ENV: "staging", RAILWAY_ENVIRONMENT_NAME: "staging", DATABASE_URL: "postgresql://u:p@db/x", APP_URL: "https://web.up.railway.app", PAYMENT_PROVIDER: "mock", INVOICING_PROVIDER: "mock", EMAIL_PROVIDER: "dev-outbox" };
  it("helyes staging-konfiguráció: indul", () => expect(workerConfigIssues(ok)).toEqual([]));
  it("fejlesztői / ismeretlen környezetben nem fut", () => {
    expect(workerConfigIssues({ ...ok, APP_ENV: undefined }).join(" ")).toMatch(/telepített környezetben/);
    expect(workerConfigIssues({ ...ok, APP_ENV: "development", RAILWAY_ENVIRONMENT_NAME: undefined }).join(" ")).toMatch(/telepített környezetben/);
  });
  it("stagingből másolt változók productionben: megtagadva", () => expect(workerConfigIssues({ ...ok, RAILWAY_ENVIRONMENT_NAME: "production" }).join(" ")).toMatch(/nem egyezik/));
  it("stagingben valódi szolgáltatóval nem fut", () => expect(workerConfigIssues({ ...ok, INVOICING_PROVIDER: "szamlazzhu" }).join(" ")).toMatch(/csak mock/));
  it("adatbázis és https cím nélkül nem fut", () => {
    expect(workerConfigIssues({ ...ok, DATABASE_URL: undefined }).join(" ")).toMatch(/DATABASE_URL/);
    expect(workerConfigIssues({ ...ok, APP_URL: "http://localhost:3000" }).join(" ")).toMatch(/https/);
  });
  it("production: jóváhagyás és élesre integrált szolgáltatók nélkül nem fut", () => {
    const prod = { ...ok, APP_ENV: "production", RAILWAY_ENVIRONMENT_NAME: "production", APP_URL: "https://example.hu" };
    expect(workerConfigIssues(prod).join(" ")).toMatch(/PRODUCTION_LAUNCH_APPROVED/);
    const live = { ...prod, BARION_POS_KEY: "0b5fe3b7-7f43-4cf2-9b1a-6c0f1f0d2a11", BARION_PAYEE: "penztar@example.test", SZAMLAZZ_AGENT_KEY: "fake-agent-key-0123456789", PAYMENT_PROVIDER: "barion", INVOICING_PROVIDER: "szamlazzhu", EMAIL_PROVIDER: "postmark", PRODUCTION_LAUNCH_APPROVED: "true" };
    expect(workerConfigIssues(live).join(" ")).toMatch(/nincs integrálva/);
    expect(workerConfigIssues(live, { liveProviders: { PAYMENT_PROVIDER: ["barion"], INVOICING_PROVIDER: ["szamlazzhu"], EMAIL_PROVIDER: ["postmark"] } })).toEqual([]);
  });
});
