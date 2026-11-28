/**
 * Staging füstteszt a VALÓDI Docker image-en (a Railway-re kerülő image helyi megfelelője).
 *
 *   pnpm smoke:docker
 *
 * Lépések: image build → friss, üres próba-adatbázis → preDeploy (migrate deploy + demó seed
 * --if-empty) → szerver staging konfigurációval → HTTP-ellenőrzések → SIGTERM (graceful shutdown)
 * → tiltott konfigurációk: a konténernek el sem szabad indulnia.
 *
 * Követelmény: futó Docker démon és helyi PostgreSQL (.env DATABASE_URL), a konténer a
 * gazdagép hálózatán fut (--network host). Railway-erőforrást NEM hoz létre, semmit nem telepít.
 *
 * Mindig a VALÓDI, Railway-re kerülő Dockerfile épül – utasításai változtatás nélkül futnak.
 * TLS-t bontó HTTPS-proxy mögött (pl. ez a fejlesztői sandbox):
 *   DOCKER_BUILD_CA=/út/proxy-ca.crt pnpm smoke:docker
 * Ekkor a szkript egy CSAK HELYI alapréteget épít (a Dockerfile rögzített alap image-e + a proxy CA,
 * https apt-források és proxy-beállítás), és azt adja át `--build-arg NODE_IMAGE=…`-ként. A Railway a
 * Dockerfile alapértelmezett, digesttel rögzített alap image-ét használja. A helyi image így tartalmazza
 * a proxy CA-t – ilyenkor a „tiszta alapréteg” ellenőrzés kimarad (a jelentés jelzi).
 */
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:http";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";

const IMAGE = "webshop-web:smoke";
const S3_PORT = Number(process.env.SMOKE_S3_PORT ?? 3291);
const s3Seen: Array<{ method: string; len: string | undefined; te: string | undefined }> = [];
const s3Store = new Map<string, Buffer>();
function startFakeS3() {
  const srv = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    s3Seen.push({ method: req.method!, len: req.headers["content-length"], te: req.headers["transfer-encoding"] });
    if (!String(req.headers.authorization ?? "").startsWith("AWS4-HMAC-SHA256")) { res.statusCode = 403; return res.end(); }
    if (req.method === "PUT" && !req.headers["content-length"]) { res.statusCode = 411; return res.end(); }
    if (req.method === "PUT") { s3Store.set(req.url!, Buffer.concat(chunks)); return res.end(); }
    const b = s3Store.get(req.url!);
    if (!b) { res.statusCode = 404; return res.end(); }
    res.end(b);
  });
  srv.listen(S3_PORT, "127.0.0.1");
  return srv;
}
const PORT = Number(process.env.SMOKE_PORT ?? 3210);
const BASE = `http://127.0.0.1:${PORT}`;

function envFile(): Record<string, string> {
  try {
    return Object.fromEntries(
      readFileSync(".env", "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }),
    );
  } catch {
    return {};
  }
}
const fileEnv = envFile();
const adminUrl = (process.env.DATABASE_URL ?? fileEnv.DATABASE_URL ?? "").split("?")[0];
if (!adminUrl) throw new Error("DATABASE_URL hiányzik (.env)");
const dbName = "webshop_smoke";
const smokeDbUrl = adminUrl.replace(/\/[^/]+$/, `/${dbName}`) + "?schema=public";

const results: Array<{ name: string; ok: boolean; detail?: string }> = [];
const check = (name: string, ok: boolean, detail?: string) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "✔" : "✘"} ${name}${detail ? ` – ${detail}` : ""}`);
};
const sh = (cmd: string, opts: { quiet?: boolean } = {}) => execSync(cmd, { stdio: opts.quiet ? "pipe" : "inherit", encoding: "utf8" });

const secret = () => randomBytes(32).toString("hex");
const BASIC_USER = "tesztelo";
const BASIC_PASS = randomBytes(18).toString("base64url");
const DEMO_PW = `Smoke-${randomBytes(12).toString("base64url")}`;
const stagingEnv: Record<string, string> = {
  APP_ENV: "staging",
  DEMO_MODE: "true",
  DATABASE_URL: smokeDbUrl,
  // 1. fázis: nincs APP_URL – a Railway által generált HTTPS-domain lesz a kanonikus cím
  RAILWAY_PUBLIC_DOMAIN: "webshop-web-staging.up.railway.app",
  SESSION_SECRET: secret(),
  PAYMENT_WEBHOOK_SECRET: secret(),
  MFA_ENCRYPTION_KEY: secret(),
  // a kötelező 2FA opcionális kapcsoló (alapból ki – tulajdonosi döntés); a füstteszt a kötelező ágat ellenőrzi
  STAFF_MFA_REQUIRED: "true",
  STAGING_ACCESS_MODE: "basic",
  STAGING_BASIC_AUTH: `${BASIC_USER}:${BASIC_PASS}`,
  DEMO_ACCOUNT_PASSWORD: DEMO_PW,
  SEED_DEMO_IF_EMPTY: "true",
  PORT: String(PORT),
  // Railway-jelenlét szimulálása (ezt a Railway injektálja): volume-ellenőrzés is fut
  RAILWAY_ENVIRONMENT_NAME: "staging",
  // fájltárolás: S3-meghajtó egy helyi, hamis S3-szerver ellen, amely a Railway Buckethez hasonlóan
  // 411-et ad Content-Length nélküli feltöltésre (élő staging-hiba regressziós tesztje)
  STORAGE_DRIVER: "s3",
  S3_ENDPOINT: `http://127.0.0.1:${S3_PORT}`,
  S3_BUCKET: "smoke-uploads",
  S3_REGION: "auto",
  S3_ACCESS_KEY_ID: "smoke-access-key",
  S3_SECRET_ACCESS_KEY: "smoke-secret-key",
  S3_FORCE_PATH_STYLE: "true",
};
const envArgs = (e: Record<string, string>) => Object.entries(e).flatMap(([k, v]) => ["-e", `${k}=${v}`]);

function buildImage() {
  const ca = process.env.DOCKER_BUILD_CA;
  const proxyArgs = ["HTTPS_PROXY", "https_proxy", "NO_PROXY", "no_proxy"].filter((k) => process.env[k]).map((k) => `--build-arg ${k}=${JSON.stringify(process.env[k])}`).join(" ");
  let baseArg = "";
  if (ca) {
    const base = /^ARG NODE_IMAGE=(\S+)$/m.exec(readFileSync("Dockerfile", "utf8"))?.[1];
    if (!base) throw new Error("A Dockerfile NODE_IMAGE alapértéke nem található.");
    const dir = mkdtempSync(path.join(tmpdir(), "ws-smoke-base-"));
    copyFileSync(ca, path.join(dir, "proxy-ca.crt"));
    const aptConf = 'Acquire::https::CaInfo "/usr/local/share/smoke-proxy-ca.crt";';
    writeFileSync(path.join(dir, "Dockerfile"), [
      `FROM ${base}`,
      "ARG HTTPS_PROXY",
      "COPY proxy-ca.crt /usr/local/share/smoke-proxy-ca.crt",
      "RUN chmod 644 /usr/local/share/smoke-proxy-ca.crt \\",
      " && sed -i 's#http://deb.debian.org#https://deb.debian.org#g' /etc/apt/sources.list.d/debian.sources \\",
      ` && echo '${aptConf}' > /etc/apt/apt.conf.d/99smoke-proxy \\`,
      ' && echo "Acquire::https::Proxy \\"$HTTPS_PROXY\\";" >> /etc/apt/apt.conf.d/99smoke-proxy',
      "ENV NODE_EXTRA_CA_CERTS=/usr/local/share/smoke-proxy-ca.crt",
      "",
    ].join("\n"));
    sh(`docker build --network host ${proxyArgs} -t webshop-smoke-base:local ${dir}`, { quiet: true });
    rmSync(dir, { recursive: true, force: true });
    baseArg = "--build-arg NODE_IMAGE=webshop-smoke-base:local";
  }
  const t0 = Date.now();
  sh(`docker build --network host ${baseArg} ${proxyArgs} -t ${IMAGE} .`);
  check("Docker image build – a valódi production Dockerfile (apt: openssl, ca-certificates, tini)", true, `${Math.round((Date.now() - t0) / 1000)} s${ca ? ", csak helyi proxy-CA alapréteggel" : ""}`);
  const size = sh(`docker image inspect ${IMAGE} --format '{{.Size}}'`, { quiet: true }).trim();
  check("Image mérete < 1,2 GB", Number(size) < 1.2e9, `${(Number(size) / 1e6).toFixed(0)} MB`);
  const user = sh(`docker image inspect ${IMAGE} --format '{{.Config.User}}'`, { quiet: true }).trim();
  check("Nem root felhasználó", user === "node", user || "(root)");
  const probe = sh(`docker run --rm --entrypoint sh ${IMAGE} -c 'for b in tini openssl prisma; do command -v $b; done; prisma --version | grep -E "^prisma "'`, { quiet: true });
  check("Image: tini, openssl, Prisma CLI megvan", /\/usr\/bin\/tini/.test(probe) && /\/usr\/bin\/openssl/.test(probe) && /prisma\s+: 6\./.test(probe), probe.split("\n").find((l) => l.startsWith("prisma"))?.trim());
  if (!ca) {
    const env = sh(`docker image inspect ${IMAGE} --format '{{range .Config.Env}}{{println .}}{{end}}'`, { quiet: true });
    check("Tiszta alapréteg: nincs proxy-CA vagy proxy az image-ben", !/NODE_EXTRA_CA_CERTS|PROXY/i.test(env));
  }
}

function run(args: string[], env: Record<string, string>, cmd: string[] = []): ChildProcess {
  return spawn("docker", ["run", "--rm", "--network", "host", ...args, ...envArgs(env), IMAGE, ...cmd], { stdio: ["ignore", "pipe", "pipe"] });
}

/** A szervernapló utolsó warn/error sora (hibás ellenőrzés részleteihez). */
function lastProblem(out: string): string {
  const line = out.split("\n").reverse().find((l) => /"level":"(error|warn)"/.test(l));
  return line ? line.slice(0, 400) : "nincs warn/error sor a naplóban (.verify/smoke-server.log)";
}

function collect(p: ChildProcess): { out: () => string; done: Promise<number> } {
  let out = "";
  p.stdout?.on("data", (d) => (out += d));
  p.stderr?.on("data", (d) => (out += d));
  return { out: () => out, done: new Promise((r) => p.on("close", (c) => r(c ?? 1))) };
}

async function runToEnd(env: Record<string, string>, cmd: string[], timeoutMs = 120_000) {
  const p = run([], env, cmd);
  const c = collect(p);
  const t = setTimeout(() => p.kill("SIGKILL"), timeoutMs);
  const code = await c.done;
  clearTimeout(t);
  return { code, out: c.out() };
}

async function waitHealthy(timeoutMs = 90_000): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.status === 200) return true;
    } catch {
      /* még indul */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

const auth = (u = BASIC_USER, p = BASIC_PASS) => ({ Authorization: `Basic ${Buffer.from(`${u}:${p}`).toString("base64")}` });

/** Valódi böngészős bejelentkezés (Playwright/Chromium), a staging kapu Basic hitelesítésével. */
async function browserLogin(password: string): Promise<{ cookie: { name: string; secure: boolean; httpOnly: boolean; sameSite: string } | null; error: string | null; cspViolations: string[]; afterLogin: string; adminRedirect: string; qrVisible: boolean }> {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ httpCredentials: { username: BASIC_USER, password: BASIC_PASS }, locale: "hu-HU" });
    const page = await ctx.newPage();
    const cspViolations: string[] = [];
    page.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) cspViolations.push(m.text().slice(0, 160)); });
    await page.goto(`http://localhost:${PORT}/belepes`);
    await page.fill("#email", "tulajdonos@demo.webshop.test");
    await page.fill("#password", password);
    await page.getByRole("button", { name: "Belépés" }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
    const c = (await ctx.cookies()).find((x) => x.name.endsWith("ws_session"));
    const error = await page.locator("[role=alert]").first().textContent({ timeout: 1000 }).catch(() => null);
    const afterLogin = new URL(page.url()).pathname;
    const qrVisible = await page.locator("[aria-label='QR-kód a hitelesítő alkalmazáshoz'] svg").isVisible().catch(() => false);
    let adminRedirect = "";
    if (c) {
      await page.goto(`http://localhost:${PORT}/admin`);
      adminRedirect = new URL(page.url()).pathname;
    }
    return { cookie: c ? { name: c.name, secure: c.secure, httpOnly: c.httpOnly, sameSite: c.sameSite } : null, error, cspViolations, afterLogin, adminRedirect, qrVisible };
  } finally {
    await browser.close();
  }
}

async function browserVisitProduct(): Promise<{ ok: boolean; detail: string }> {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ httpCredentials: { username: BASIC_USER, password: BASIC_PASS } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
    await page.goto(`http://localhost:${PORT}/termek/keramia-bogre-3dl`, { waitUntil: "networkidle" });
    const variants = await page.getByRole("radio").count();
    const h1 = (await page.locator("h1").first().textContent()) ?? "";
    return { ok: variants > 1 && !/Váratlan hiba/.test(h1) && errors.length === 0, detail: errors[0] ?? h1.slice(0, 60) };
  } finally {
    await browser.close();
  }
}

async function main() {
  buildImage();
  const fakeS3 = startFakeS3();

  sh(`psql "${adminUrl}" -qc "DROP DATABASE IF EXISTS ${dbName}" -c "CREATE DATABASE ${dbName}"`, { quiet: true });
  check("Friss, üres próba-adatbázis", true, dbName);

  // ---- tiltott konfigurációk: a szervernek el sem szabad indulnia
  const refusals: Array<[string, Record<string, string>]> = [
    ["staging hozzáférés-védelem nélkül", { ...stagingEnv, STAGING_ACCESS_MODE: "off" }],
    ["hiányzó SESSION_SECRET", { ...stagingEnv, SESSION_SECRET: "" }],
    ["hiányzó MFA_ENCRYPTION_KEY (munkatársi 2FA kulcs)", { ...stagingEnv, MFA_ENCRYPTION_KEY: "" }],
    ["példa-titok (.env.example)", { ...stagingEnv, SESSION_SECRET: "change-me-dev-only-secret-min-32-chars-long" }],
    ["staging + valódi fizetési szolgáltató", { ...stagingEnv, PAYMENT_PROVIDER: "barion" }],
    ["staging + indexelés", { ...stagingEnv, PUBLIC_INDEXING: "true" }],
    ["Railway-n APP_ENV nélkül", { ...stagingEnv, APP_ENV: "" }],
    ["helyi tárolás volume nélkül", { ...stagingEnv, STORAGE_DRIVER: "local", RAILWAY_VOLUME_MOUNT_PATH: "" }],
    ["gyenge Basic Auth jelszó", { ...stagingEnv, STAGING_BASIC_AUTH: "tesztelo:rovid" }],
    ["APP_ENV ≠ Railway-környezet neve (stagingből másolt változók)", { ...stagingEnv, RAILWAY_ENVIRONMENT_NAME: "production" }],
    ["staging APP_URL és generált Railway-domain nélkül", { ...stagingEnv, RAILWAY_PUBLIC_DOMAIN: "" }],
    ["staging egy PR-környezetben (Railway-név ≠ APP_ENV)", { ...stagingEnv, RAILWAY_ENVIRONMENT_NAME: "webshop-pr-7" }],
  ];
  for (const [name, env] of refusals) {
    const { code, out } = await runToEnd(env, [], 60_000);
    check(`Indulás megtagadva: ${name}`, code !== 0 && /startup refused|Hibás telepítési konfiguráció/.test(out), `kilépési kód ${code}`);
  }

  // ---- preDeploy: migráció + demó seed üres adatbázisra
  const pre = await runToEnd(stagingEnv, ["sh", "docker/predeploy.sh"], 180_000);
  check("preDeploy: prisma migrate deploy + seed --if-empty", pre.code === 0 && /migrate deploy: done/.test(pre.out) && /Demó adatok betöltve/.test(pre.out), `kód ${pre.code}`);
  const migrations = sh(`psql "${adminUrl.replace(/\/[^/]+$/, `/${dbName}`)}" -tAc 'select count(*) from "_prisma_migrations" where finished_at is not null'`, { quiet: true }).trim();
  check("Migrációk alkalmazva", Number(migrations) >= 1, `${migrations} migráció`);
  const pre2 = await runToEnd(stagingEnv, ["sh", "docker/predeploy.sh"], 180_000);
  check("preDeploy ismételhető (idempotens, nem tölti újra a seedet)", pre2.code === 0 && /kihagyva/.test(pre2.out), `kód ${pre2.code}`);
  const noEnv = await runToEnd({ ...stagingEnv, APP_ENV: "" }, ["sh", "docker/predeploy.sh"], 60_000);
  check("preDeploy APP_ENV nélkül megtagadva", noEnv.code !== 0, `kód ${noEnv.code}`);
  const prodSeed = await runToEnd({ ...stagingEnv, APP_ENV: "production" }, ["node", "dist/ops/seed.mjs"], 60_000);
  check("Demó seed production módban tiltott", prodSeed.code !== 0 && /production környezetben tiltott/.test(prodSeed.out));

  // ---- ütemezett outbox-futtató (Railway cron): ugyanabból az image-ből, a web domainjére mutató linkekkel
  const workerEnv = { APP_ENV: "staging", RAILWAY_ENVIRONMENT_NAME: "staging", DEMO_MODE: "true", DATABASE_URL: smokeDbUrl, WEB_PUBLIC_DOMAIN: "webshop-web-staging.up.railway.app", PAYMENT_PROVIDER: "mock", INVOICING_PROVIDER: "mock", EMAIL_PROVIDER: "dev-outbox" };
  const worker = await runToEnd(workerEnv, ["node", "dist/ops/outbox-run.mjs"], 60_000);
  check("Outbox-futtató (cron) lefut és kilép (kód 0, strukturált napló)", worker.code === 0 && /"message":"outbox worker run"/.test(worker.out), `kód ${worker.code}`);
  const workerBad = await runToEnd({ ...workerEnv, INVOICING_PROVIDER: "szamlazzhu" }, ["node", "dist/ops/outbox-run.mjs"], 60_000);
  check("Outbox-futtató stagingben valódi számlázóval megtagadva", workerBad.code === 1 && /outbox worker refused/.test(workerBad.out), `kód ${workerBad.code}`);
  const workerProd = await runToEnd({ ...workerEnv, APP_ENV: "production", RAILWAY_ENVIRONMENT_NAME: "production", APP_URL: "https://example.hu" }, ["node", "dist/ops/outbox-run.mjs"], 60_000);
  check("Outbox-futtató productionben jóváhagyás nélkül megtagadva", workerProd.code === 1 && /PRODUCTION_LAUNCH_APPROVED/.test(workerProd.out), `kód ${workerProd.code}`);

  // ---- véletlen production: semmilyen konfigurációval nem indulhat (nincs jóváhagyás, nincs integrált valódi szolgáltató)
  const prodBase = { ...stagingEnv, APP_ENV: "production", RAILWAY_ENVIRONMENT_NAME: "production", DEMO_MODE: "", ALLOW_DEMO_SEED: "", SEED_DEMO_IF_EMPTY: "", STAGING_ACCESS_MODE: "", STAGING_BASIC_AUTH: "", APP_URL: "https://example.hu", PAYMENT_PROVIDER: "barion", INVOICING_PROVIDER: "szamlazzhu", EMAIL_PROVIDER: "postmark" };
  const prodNoApproval = await runToEnd(prodBase, [], 60_000);
  check("Production nem indul élesítési jóváhagyás nélkül", prodNoApproval.code !== 0 && /PRODUCTION_LAUNCH_APPROVED/.test(prodNoApproval.out), `kód ${prodNoApproval.code}`);
  const prodApproved = await runToEnd({ ...prodBase, PRODUCTION_LAUNCH_APPROVED: "true" }, [], 60_000);
  check("Production jóváhagyással sem indul: nincs integrált valódi szolgáltató", prodApproved.code !== 0 && /nincs integrálva/.test(prodApproved.out), `kód ${prodApproved.code}`);
  const prodStagingCopy = await runToEnd({ ...stagingEnv, RAILWAY_ENVIRONMENT_NAME: "production" }, [], 60_000);
  check("Stagingből szinkronizált/másolt konfiguráció a production környezetben nem indul", prodStagingCopy.code !== 0 && /nem egyezik a Railway-környezet nevével/.test(prodStagingCopy.out));
  const prodPre = await runToEnd(prodBase, ["sh", "docker/predeploy.sh"], 60_000);
  check("Production-migráció jóváhagyás nélkül megtagadva (preDeploy)", prodPre.code !== 0 && /production launch not approved/.test(prodPre.out));
  const prodPreCopy = await runToEnd({ ...stagingEnv, RAILWAY_ENVIRONMENT_NAME: "production" }, ["sh", "docker/predeploy.sh"], 60_000);
  check("Staging-konfiguráció a production környezetben: migráció megtagadva", prodPreCopy.code !== 0 && /does not match the Railway environment name/.test(prodPreCopy.out));

  // ---- szerver staging módban
  const server = run(["--name", "webshop-smoke"], stagingEnv);
  const srv = collect(server);
  try {
    const healthy = await waitHealthy();
    check("Szerver elindul, /api/health 200", healthy);
    const h = await fetch(`${BASE}/api/health`).then((r) => r.json());
    check("Health: adatbázis ok, appEnv=staging, titok nincs a válaszban", h.database === "ok" && h.appEnv === "staging" && !JSON.stringify(h).includes(stagingEnv.SESSION_SECRET));

    const noAuth = await fetch(`${BASE}/`, { redirect: "manual" });
    check("Kapu: hitelesítés nélkül 401 + Basic kihívás", noAuth.status === 401 && /Basic/.test(noAuth.headers.get("www-authenticate") ?? ""), String(noAuth.status));
    const wrong = await fetch(`${BASE}/admin`, { headers: auth(BASIC_USER, "rossz-jelszo-1234567890"), redirect: "manual" });
    check("Kapu: hibás jelszóval 401", wrong.status === 401, String(wrong.status));
    const staticNoAuth = await fetch(`${BASE}/icon.svg`);
    check("Kapu: statikus fájl is védett", staticNoAuth.status === 401, String(staticNoAuth.status));
    const apiNoAuth = await fetch(`${BASE}/api/v1/products`);
    check("Kapu: API is védett", apiNoAuth.status === 401, String(apiNoAuth.status));
    const ok = await fetch(`${BASE}/`, { headers: auth() });
    const body = await ok.text();
    check("Kapu: helyes hitelesítéssel 200", ok.status === 200 && body.includes("MINTABOLT"), String(ok.status));

    const hd = ok.headers;
    check("CSP fejléc (default-src 'self', object-src 'none', frame-ancestors)", /default-src 'self'/.test(hd.get("content-security-policy") ?? "") && /object-src 'none'/.test(hd.get("content-security-policy") ?? "") && !/unsafe-eval/.test(hd.get("content-security-policy") ?? ""));
    check("HSTS, nosniff, noindex, no-store", Boolean(hd.get("strict-transport-security")) && hd.get("x-content-type-options") === "nosniff" && /noindex/.test(hd.get("x-robots-tag") ?? "") && /no-store/.test(hd.get("cache-control") ?? ""));
    const robots = await fetch(`${BASE}/robots.txt`, { headers: auth() }).then((r) => r.text());
    check("robots.txt mindent tilt", /Disallow: \/\s*$/m.test(robots));

    const hook = await fetch(`${BASE}/api/payments/webhook/mock`, { method: "POST", headers: { ...auth(), "x-mock-signature": "hamis" }, body: JSON.stringify({ providerRef: "x", status: "SUCCEEDED" }) });
    check("Mock fizetési webhook stagingben él, de hamis aláírást elutasít (400; élesben 404)", hook.status === 400, String(hook.status));
    const hookNoGate = await fetch(`${BASE}/api/payments/webhook/mock`, { method: "POST", body: "{}" });
    check("Webhook sem kerüli meg a staging kaput", hookNoGate.status === 401, String(hookNoGate.status));
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    const fd = new FormData();
    fd.set("purpose", "PRODUCT_IMAGE");
    fd.set("file", new Blob([png], { type: "image/png" }), "termek.png");
    const up = await fetch(`${BASE}/api/uploads`, { method: "POST", body: fd, headers: auth() });
    check("Feltöltés vendégként tiltott (csak jogosult munkatárs tölthet fel; az S3-meghajtót a storage teszt hamis S3-mal ellenőrzi)", up.status === 403, up.status === 403 ? "403" : `${up.status} · ${lastProblem(srv.out())}`);
    const missing = await fetch(`${BASE}/api/uploads/nemletezo`, { headers: auth() });
    check("Nem létező feltöltés: 404", missing.status === 404, String(missing.status));
    const productHtml = await fetch(`${BASE}/termek/keramia-bogre-3dl`, { headers: auth() }).then((r) => r.text());
    const chunk = /\/_next\/static\/chunks\/app\/\(shop\)\/termek\/[^"]+\.js/.exec(productHtml)?.[0];
    const chunkEnc = chunk ? await fetch(`${BASE}${chunk.replace("(shop)", "%28shop%29")}`, { headers: auth() }) : null;
    check("Dinamikus útvonal JS-darabja kódolt zárójellel is betölt (%28shop%29 – proxy-normalizálás)", chunkEnc?.status === 200 && /javascript/.test(chunkEnc.headers.get("content-type") ?? ""), chunk ? String(chunkEnc?.status) : "nincs chunk a HTML-ben");
    const product = await browserVisitProduct();
    check("Dinamikus termékoldal böngészőben betölt (nincs ChunkLoadError / hibaoldal)", product.ok, product.detail);

    const known = await browserLogin("Demo-jelszo-2026");
    check("Nyilvánosan ismert demójelszó elutasítva", !known.cookie, known.error ?? "");
    const good = await browserLogin(DEMO_PW);
    check("Bejelentkezés a saját DEMO_ACCOUNT_PASSWORD-del (böngészőből)", Boolean(good.cookie), good.cookie?.name ?? good.error ?? "nincs süti");
    check("Munkamenet-süti: __Host- előtag, Secure, HttpOnly, SameSite=Lax", good.cookie?.name === "__Host-ws_session" && good.cookie.secure && good.cookie.httpOnly && good.cookie.sameSite === "Lax", JSON.stringify(good.cookie));
    check("Nincs CSP-sértés a belépési folyamatban (a 2FA-beállító oldallal és a QR-kóddal együtt)", good.cspViolations.length === 0, good.cspViolations[0]);
    check("STAFF_MFA_REQUIRED=true: munkatárs jelszó után a kétlépcsős beállításra kerül, QR-kód látható", good.afterLogin === "/belepes/ketlepcsos/beallitas" && good.qrVisible, `${good.afterLogin} · QR: ${good.qrVisible}`);
    check("Második faktor nélkül az admin felület nem érhető el", good.adminRedirect.startsWith("/belepes/ketlepcsos"), good.adminRedirect);
    for (let i = 0; i < 5; i++) await browserLogin(`rossz-jelszo-${i}-xxxxxxxx`);
    const afterMany = await browserLogin(DEMO_PW);
    check("Rate limiting: hibás próbálkozások után a helyes jelszó is blokkolva", !afterMany.cookie && /Túl sok/.test(afterMany.error ?? ""), afterMany.error ?? "");

    const logs = srv.out();
    const jsonLines = logs.split("\n").filter((l) => l.startsWith("{"));
    check("Strukturált JSON napló (level, message, env)", jsonLines.some((l) => { try { const j = JSON.parse(l); return j.message === "server starting" && j.env === "staging" && j.level === "info"; } catch { return false; } }));
    check("APP_URL nélkül a generált Railway-domain a kanonikus cím (1. fázis)", jsonLines.some((l) => { try { return JSON.parse(l).appUrl === "https://webshop-web-staging.up.railway.app"; } catch { return false; } }));
    check("Titok nem kerül a naplóba", !logs.includes(stagingEnv.SESSION_SECRET) && !logs.includes(BASIC_PASS) && !logs.includes(DEMO_PW));

    // ---- graceful shutdown
    const t0 = Date.now();
    execSync("docker kill --signal=SIGTERM webshop-smoke");
    const code = await Promise.race([srv.done, new Promise<number>((r) => setTimeout(() => r(-1), 40_000))]);
    const secs = (Date.now() - t0) / 1000;
    check("Graceful shutdown SIGTERM-re (kilépési kód 0, < 30 s)", code === 0 && secs < 30, `kód ${code}, ${secs.toFixed(1)} s`);
    check("Leállítás naplózva", /"message":"shutdown started"/.test(srv.out()));
  } finally {
    // a konténer teljes naplója hibakereséshez (a .verify/ gitignore-olt; titok nincs benne – lásd „Titok nem kerül a naplóba”)
    try { mkdirSync(".verify", { recursive: true }); writeFileSync(".verify/smoke-server.log", srv.out()); } catch { /* nem kritikus */ }
    try { execSync("docker rm -f webshop-smoke", { stdio: "ignore" }); } catch { /* már leállt */ }
  }

  fakeS3.close();
  sh(`psql "${adminUrl}" -qc "DROP DATABASE IF EXISTS ${dbName}"`, { quiet: true });
  const failed = results.filter((r) => !r.ok);
  console.log(`\nDocker staging füstteszt: ${results.length - failed.length}/${results.length} rendben`);
  mkdirSync(".verify", { recursive: true });
  writeFileSync(".verify/docker-smoke.json", JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  process.exit(failed.length ? 1 : 0);
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
