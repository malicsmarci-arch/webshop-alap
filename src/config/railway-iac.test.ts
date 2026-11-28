/**
 * A Railway Infrastructure as Code fájl (.railway/railway.ts) kiértékelése a hivatalos `railway`
 * SDK-val – Railway-fiók és hálózat nélkül. Ellenőrzi, hogy a staging/production konfiguráció
 * megfelel a telepítési szabályoknak, és nem tartalmaz titkot, GitHub-forrást vagy domaint.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { createRailwayContext } from "railway/iac";
import program from "../../.railway/railway";
import { deploymentConfigIssues, workerConfigIssues } from "./runtime";

const integrated = { PAYMENT_PROVIDER: ["barion"], INVOICING_PROVIDER: ["szamlazzhu"], EMAIL_PROVIDER: ["postmark"] };

type Var = { type: string; value?: string | { isSealed?: boolean; preserveExisting?: boolean; value?: string }; resource?: string; output?: string };
type Node = { address: string; type: string; name: string; source?: unknown; build?: Record<string, unknown>; deploy?: Record<string, unknown>; variables?: Record<string, Var>; networking?: unknown; config?: Record<string, unknown> };

const evaluate = async (environment: string, command = "plan", approved = false) => {
  const prev = process.env.IAC_PRODUCTION_APPROVED;
  if (approved) process.env.IAC_PRODUCTION_APPROVED = "approved";
  else delete process.env.IAC_PRODUCTION_APPROVED;
  try {
    return await evaluateRaw(environment, command);
  } finally {
    if (prev === undefined) delete process.env.IAC_PRODUCTION_APPROVED;
    else process.env.IAC_PRODUCTION_APPROVED = prev;
  }
};
const evaluateRaw = async (environment: string, command: string) =>
  (await (program as unknown as (ctx: unknown) => Promise<{ name: string; resources: Node[] }> | { name: string; resources: Node[] })(createRailwayContext({ environment, command } as never)));
const web = (p: { resources: Node[] }) => p.resources.find((r) => r.address === "service.web")!;
const outbox = (p: { resources: Node[] }) => p.resources.find((r) => r.address === "service.outbox")!;

/** A Railway-ben futó változókészlet szimulálása: literálok + a hivatkozások/preserve helyén próbaértékek */
function runtimeEnv(node: Node, railwayEnv: string, secrets: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = { RAILWAY_ENVIRONMENT_NAME: railwayEnv, RAILWAY_PROJECT_ID: "p" };
  for (const [k, v] of Object.entries(node.variables ?? {})) {
    if (v.type === "literal") out[k] = String(v.value ?? "");
    else if (v.type === "reference") out[k] = v.output === "ENDPOINT" ? "https://t3.storageapi.dev" : v.output === "DATABASE_URL" ? "postgresql://u:p@postgres.railway.internal:5432/railway" : `ref-${v.output}`;
    else if ((v.type === "preserve" || v.type === "raw") && secrets[k] !== undefined) out[k] = secrets[k];
  }
  for (const [k, v] of Object.entries(secrets)) if (!(k in out)) out[k] = v; // Railway-injektált értékek (pl. RAILWAY_PUBLIC_DOMAIN)
  return out;
}

describe("Railway IaC – egyetlen konfigurációs forrás", () => {
  it("nincs elavult Config as Code fájl (railway.json / railway.toml), és csak egy IaC-nyelv van", () => {
    expect(existsSync("railway.json")).toBe(false);
    expect(existsSync("railway.toml")).toBe(false);
    expect(existsSync(".railway/railway.py") || existsSync(".railway/railway.go")).toBe(false);
    const tracked = execSync("git ls-files", { encoding: "utf8" }).split("\n");
    expect(tracked.filter((f) => /(^|\/)railway\.(json|toml)$/.test(f))).toEqual([]);
  });
  it("az SDK verziója rögzített", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    expect(pkg.devDependencies.railway).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe("Railway IaC – staging", async () => {
  const p = await evaluate("staging");
  const w = web(p);
  it("erőforrások: web + outbox-futtató + Postgres + privát bucket (EU), semmi más", () => {
    expect(p.name).toBe("webshop");
    expect(p.resources.map((r) => r.address).sort()).toEqual(["bucket.uploads", "database.Postgres", "service.outbox", "service.web"]);
    expect(p.resources.find((r) => r.address === "bucket.uploads")?.config?.region).toBe("ams");
    const db = p.resources.find((r) => r.address === "database.Postgres") as unknown as Record<string, unknown>;
    expect(JSON.stringify(db)).toContain('"ams"'); // az adatbázis is EU-ban (Amszterdam)
    // a Railway által ténylegesen létrehozott sablon-image (PG 18); a teljes készlet PG 18.7-en is zöld
    expect(db).toMatchObject({ engine: "postgres", image: "ghcr.io/railwayapp-templates/postgres-ssl:18", output: "DATABASE_URL" });
  });
  it("Dockerfile build, preDeploy migráció időkorláttal, healthcheck, restart policy, draining, EU régió, erőforráskorlát", () => {
    expect(w.build).toMatchObject({ builder: "DOCKERFILE", dockerfilePath: "Dockerfile" });
    expect(existsSync(String(w.build?.dockerfilePath))).toBe(true);
    expect(w.deploy).toMatchObject({
      startCommand: "node dist/ops/start.mjs",
      preDeployCommand: ["sh docker/predeploy.sh"],
      healthcheckPath: "/api/health",
      restartPolicyType: "ON_FAILURE",
      sleepApplication: true, // staging: alvó mód (költségkeret)
      multiRegionConfig: { ams: { numReplicas: 1 } }, // 1 példány, EU West (Amszterdam)
    });
    expect(Number(w.deploy?.preDeployTimeoutSeconds)).toBeGreaterThanOrEqual(300);
    expect(Number(w.deploy?.preDeployTimeoutSeconds)).toBeLessThanOrEqual(3600);
    expect(Number(w.deploy?.drainingSeconds)).toBeGreaterThan(25); // az alkalmazás 25 s után maga kilép
    expect(Number(w.deploy?.restartPolicyMaxRetries)).toBeGreaterThan(0);
    expect(w.deploy?.limitOverride).toEqual({ containers: { cpu: 1, memoryBytes: 1024 ** 3 } });
    expect(existsSync("docker/predeploy.sh") && existsSync("src/app/api/health/route.ts")).toBe(true);
    expect(readFileSync("Dockerfile", "utf8")).toContain('CMD ["node", "dist/ops/start.mjs"]');
  });
  it("NINCS GitHub-forrás (automatikus deploy nem jöhet létre) és nincs domain/hálózati beállítás", () => {
    expect(w.source).toBeUndefined();
    expect(w.networking).toBeUndefined();
  });
  it("titok nincs a fájlban: minden titkos kulcs preserve(), a bucket-kulcsok hivatkozások", () => {
    // titkok: meglévő érték megtartása + sealed; érték a fájlban nincs
    for (const k of ["SESSION_SECRET", "PAYMENT_WEBHOOK_SECRET", "MFA_ENCRYPTION_KEY", "STAGING_BASIC_AUTH", "DEMO_ACCOUNT_PASSWORD"]) expect(w.variables?.[k], k).toEqual({ type: "preserve" });
    for (const k of ["S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "DATABASE_URL"]) expect(w.variables?.[k]?.type, k).toBe("reference");
    const literals = Object.entries(w.variables ?? {}).filter(([, v]) => v.type === "literal");
    for (const [k, v] of literals) expect(`${k}=${v.value}`).not.toMatch(/SECRET=|PASSWORD=|postgresql:\/\/|BEGIN|sk_live/i);
  });
  it("staging: kizárólag mock integrációk, demó mód, Basic Auth kapu, noindex", () => {
    expect(w.variables).toMatchObject({
      APP_ENV: { value: "staging" },
      DEMO_MODE: { value: "true" },
      PAYMENT_PROVIDER: { value: "mock" },
      INVOICING_PROVIDER: { value: "mock" },
      EMAIL_PROVIDER: { value: "dev-outbox" },
      STAGING_ACCESS_MODE: { value: "basic" },
      PUBLIC_INDEXING: { value: "false" },
      S3_FORCE_PATH_STYLE: { value: "false" },
    });
  });
  it("a kiértékelt staging-változók – titkok kitöltése után – átmennek az indulási szabályokon", () => {
    expect(w.variables?.APP_URL?.value).toBe("https://staging.example.hu"); // 2. fázis: saját domain
    const env = runtimeEnv(w, "staging", { RAILWAY_PUBLIC_DOMAIN: "webshop-web-staging.up.railway.app", SESSION_SECRET: "a".repeat(64), PAYMENT_WEBHOOK_SECRET: "b".repeat(64), MFA_ENCRYPTION_KEY: "m".repeat(64), STAGING_BASIC_AUTH: "anna:Q8v2-kX9p-Lm4t-Zr7w", DEMO_ACCOUNT_PASSWORD: "Sajat-Eros-Jelszo-2026" });
    expect(deploymentConfigIssues(env)).toEqual([]);
    // titkok nélkül a szerver nem indulna el
    expect(deploymentConfigIssues(runtimeEnv(w, "staging", {})).join(" ")).toMatch(/SESSION_SECRET/);
  });
});

describe("Railway IaC – ütemezett outbox-futtató", async () => {
  const p = await evaluate("staging");
  const o = outbox(p);
  it("cron szerint fut, lefut és kilép: nincs újraindítás, healthcheck, preDeploy (migráció), alvó mód, domain, GitHub-forrás", () => {
    expect(o.build).toMatchObject({ builder: "DOCKERFILE", dockerfilePath: "Dockerfile" });
    expect(o.deploy).toMatchObject({ startCommand: "node dist/ops/outbox-run.mjs", cronSchedule: "*/15 * * * *", restartPolicyType: "NEVER" });
    for (const k of ["preDeployCommand", "healthcheckPath", "sleepApplication"]) expect(o.deploy?.[k], k).toBeUndefined();
    expect(o.deploy?.limitOverride).toEqual({ containers: { cpu: 1, memoryBytes: 512 * 1024 ** 2 } });
    expect(o.source).toBeUndefined();
    expect(o.networking).toBeUndefined();
  });
  it("staging: csak mock szolgáltatók, a web adatbázisa hivatkozásként, a kanonikus cím a staging-domain; titok nincs", () => {
    expect(o.variables).toMatchObject({ APP_ENV: { value: "staging" }, PAYMENT_PROVIDER: { value: "mock" }, INVOICING_PROVIDER: { value: "mock" }, EMAIL_PROVIDER: { value: "dev-outbox" } });
    expect(o.variables?.DATABASE_URL?.type).toBe("reference");
    expect(o.variables?.APP_URL?.value).toBe("https://staging.example.hu"); // a levelek linkjei a web kanonikus címére
    expect(o.variables?.WEB_PUBLIC_DOMAIN).toMatchObject({ type: "reference", output: "RAILWAY_PUBLIC_DOMAIN" }); // tartalék, nem törlődik
    for (const k of ["SESSION_SECRET", "PAYMENT_WEBHOOK_SECRET", "STAGING_BASIC_AUTH", "DEMO_ACCOUNT_PASSWORD", "S3_SECRET_ACCESS_KEY"]) expect(o.variables?.[k], k).toBeUndefined();
  });
  it("a kiértékelt változókkal a futtató indulási ellenőrzése átmegy", () => {
    const env = runtimeEnv(o, "staging", {});
    expect(workerConfigIssues(env)).toEqual([]);
  });
  it("production: a futtató sem indul mock szolgáltatóval vagy jóváhagyás nélkül", async () => {
    const po = outbox(await evaluate("production", "plan", true));
    expect(po.variables?.APP_URL?.value).toBe("https://example.hu");
    for (const k of ["PAYMENT_PROVIDER", "INVOICING_PROVIDER", "EMAIL_PROVIDER", "PRODUCTION_LAUNCH_APPROVED"]) expect(po.variables?.[k]?.type, k).toBe("preserve");
    expect(workerConfigIssues(runtimeEnv(po, "production", { PAYMENT_PROVIDER: "mock", INVOICING_PROVIDER: "mock", EMAIL_PROVIDER: "dev-outbox" })).join(" ")).toMatch(/mock.*PRODUCTION_LAUNCH_APPROVED/s);
    const real = { PAYMENT_PROVIDER: "barion", INVOICING_PROVIDER: "szamlazzhu", EMAIL_PROVIDER: "postmark", PRODUCTION_LAUNCH_APPROVED: "true", BARION_POS_KEY: "0b5fe3b7-7f43-4cf2-9b1a-6c0f1f0d2a11", BARION_PAYEE: "penztar@example.test", SZAMLAZZ_AGENT_KEY: "fake-agent-key-0123456789" };
    expect(workerConfigIssues(runtimeEnv(po, "production", real)).join(" ")).toMatch(/nincs integrálva/);
    expect(workerConfigIssues(runtimeEnv(po, "production", real), { liveProviders: integrated })).toEqual([]);
  });
});

describe("Railway IaC – production (jövőbeli)", async () => {
  const p = await evaluate("production", "plan", true);
  const w = web(p);
  it("plan futtatható; demó mód, demó seed és staging-kapu nincs; szolgáltatók és titkok preserve()", () => {
    expect(w.variables?.APP_ENV?.value).toBe("production");
    expect(w.deploy?.sleepApplication).toBe(false); // production mindig fut
    for (const k of ["DEMO_MODE", "ALLOW_DEMO_SEED", "SEED_DEMO_IF_EMPTY", "DEMO_ACCOUNT_PASSWORD", "STAGING_ACCESS_MODE", "STAGING_BASIC_AUTH"]) expect(w.variables?.[k], k).toBeUndefined();
    for (const k of ["PAYMENT_PROVIDER", "INVOICING_PROVIDER", "EMAIL_PROVIDER", "PRODUCTION_LAUNCH_APPROVED"]) expect(w.variables?.[k]?.type, k).toBe("preserve");
    for (const k of ["SESSION_SECRET", "PAYMENT_WEBHOOK_SECRET", "MFA_ENCRYPTION_KEY"]) expect(w.variables?.[k], k).toEqual({ type: "preserve" });
    expect(w.source).toBeUndefined();
  });
  it("mock szolgáltatóval a production nem indulna; valódi szolgáltatóval igen", () => {
    const secrets = { SESSION_SECRET: "c".repeat(64), PAYMENT_WEBHOOK_SECRET: "d".repeat(64), MFA_ENCRYPTION_KEY: "e".repeat(64), PRODUCTION_LAUNCH_APPROVED: "true" };
    expect(deploymentConfigIssues(runtimeEnv(w, "production", { ...secrets, PAYMENT_PROVIDER: "mock", INVOICING_PROVIDER: "mock", EMAIL_PROVIDER: "dev-outbox" })).join(" ")).toMatch(/mock/);
    const real = runtimeEnv(w, "production", { ...secrets, BARION_POS_KEY: "0b5fe3b7-7f43-4cf2-9b1a-6c0f1f0d2a11", BARION_PAYEE: "penztar@example.test", SZAMLAZZ_AGENT_KEY: "fake-agent-key-0123456789", PAYMENT_PROVIDER: "barion", INVOICING_PROVIDER: "szamlazzhu", EMAIL_PROVIDER: "postmark" });
    expect(deploymentConfigIssues(real).join(" ")).toMatch(/nincs integrálva/); // ma: nincs integrált valódi szolgáltató
    expect(deploymentConfigIssues(real, { liveProviders: integrated })).toEqual([]); // jövőben, integráció után
  });
  it("production `plan` és `apply` is csak kifejezett engedéllyel; ismeretlen környezet hibát ad", async () => {
    await expect(Promise.resolve().then(() => evaluate("production", "apply"))).rejects.toThrow(/jóváhagyáshoz kötött/);
    await expect(Promise.resolve().then(() => evaluate("production", "plan"))).rejects.toThrow(/jóváhagyáshoz kötött/);
    await expect(Promise.resolve().then(() => evaluate("production", "pull"))).rejects.toThrow(/jóváhagyáshoz kötött/);
    await expect(Promise.resolve().then(() => evaluate("dev"))).rejects.toThrow(/Ismeretlen Railway-környezet/);
    await expect(Promise.resolve().then(() => evaluate("staging", "apply"))).resolves.toBeTruthy();
  });
});
