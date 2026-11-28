/**
 * A telepítési fájlok (Dockerfile, .dockerignore, preDeploy, migrációk; a Railway IaC: railway-iac.test.ts) statikus ellenőrzése –
 * hogy egy későbbi módosítás ne vezessen be titkot, root futtatást, hiányzó healthchecket stb.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");
const pkg = JSON.parse(read("package.json"));
const dockerfile = read("Dockerfile");

describe("Dockerfile", () => {
  it("többlépcsős build, nem root futtatás, tini PID 1, standalone kimenet", () => {
    expect(dockerfile).toMatch(/FROM .* AS deps/);
    expect(dockerfile).toMatch(/FROM .* AS build/);
    expect(dockerfile).toMatch(/FROM .* AS runner/);
    expect(dockerfile).toMatch(/^USER node$/m);
    expect(dockerfile).toMatch(/ENTRYPOINT \["\/usr\/bin\/tini", "--"\]/);
    expect(dockerfile).toContain(".next/standalone");
    expect(dockerfile).toMatch(/CMD \["node", "dist\/ops\/start.mjs"\]/);
  });
  it("reprodukálható: lockfile, rögzített Prisma CLI verzió = package.json", () => {
    expect(dockerfile).toContain("pnpm install --frozen-lockfile");
    expect(dockerfile).toContain(`ARG PRISMA_VERSION=${pkg.devDependencies?.prisma ?? pkg.dependencies?.prisma}`);
    expect(dockerfile).toMatch(/corepack install/); // a packageManager mezőben rögzített pnpm
  });
  it("Node major verzió megfelel az engines mezőnek, Debian bookworm (Prisma binaryTarget)", () => {
    expect(dockerfile).toMatch(/ARG NODE_IMAGE=node:22-bookworm-slim@sha256:[a-f0-9]{64}/); // digesttel rögzítve
    expect(read("prisma/schema.prisma")).toContain('"debian-openssl-3.0.x"');
  });
  it("nincs titok: csak NEXT_PUBLIC_* és verzió build-argumentum, nincs .env másolás", () => {
    const args = [...dockerfile.matchAll(/^ARG (\w+)/gm)].map((m) => m[1]);
    for (const a of args) expect(a, a).toMatch(/^(NODE_IMAGE|PRISMA_VERSION|NEXT_PUBLIC_[A-Z0-9_]+)$/);
    // proxy-CA vagy egyéb build-trükk nem kerülhet a production Dockerfile-ba
    expect(dockerfile).not.toMatch(/^(ENV|ARG) .*(CA_CERT|NODE_EXTRA_CA)/m);
  });
  it("Railway-kompatibilis: csak cache mount engedett (a Railway buildere secret/ssh/bind mountot nem fogad el)", () => {
    for (const m of dockerfile.matchAll(/--mount=([^\s]+)/g)) expect(m[1], m[0]).toMatch(/^type=cache\b/);
    expect(dockerfile).not.toMatch(/SECRET|PASSWORD|API_KEY|DATABASE_URL/);
    expect(dockerfile).not.toMatch(/COPY .*\.env/);
  });
  it(".dockerignore: titok, git, helyi adat és build-kimenet kizárva", () => {
    const di = read(".dockerignore");
    for (const p of [".env", ".git", "node_modules", "storage", ".next", ".verify"]) expect(di.split("\n")).toContain(p);
  });
});

describe("preDeploy szkript", () => {
  const sh = read("docker/predeploy.sh");
  it("csak migrate deploy (nem reset / push / dev), APP_ENV kötelező, seed csak stagingben --if-empty", () => {
    expect(sh).toContain("set -eu");
    expect(sh).toContain("prisma migrate deploy");
    expect(sh).not.toMatch(/migrate (reset|dev)|db push|--accept-data-loss|--force-reset/);
    expect(sh).toMatch(/staging\|production\) ;;/);
    expect(sh).toMatch(/"\$APP_ENV" = "staging"[^\n]*SEED_DEMO_IF_EMPTY/);
    expect(sh).toContain("--if-empty");
  });
  it("időkorlátok: adatbázis-oldali lock_timeout és statement_timeout, folyamat-szintű timeout; nincs automatikus feloldás", () => {
    expect(sh).toMatch(/lock_timeout%3D\$\{MIGRATE_LOCK_TIMEOUT\}/);
    expect(sh).toMatch(/statement_timeout%3D\$\{MIGRATE_STATEMENT_TIMEOUT\}/);
    expect(sh).toMatch(/timeout --signal=TERM --kill-after=\d+ "\$MIGRATE_TIMEOUT_SECONDS"/);
    expect(sh).not.toMatch(/migrate resolve|--accept-data-loss/);
  });
});

describe("migrációk – visszafelé kompatibilitás („bővít, majd szűkít”)", () => {
  // A pre-deploy migráció alatt és egy sikertelen telepítés után a RÉGI kódverzió fut az ÚJ sémán,
  // ezért egy migráció nem törölhet, nem nevezhet át, nem szigoríthat és nem írhat át típust.
  // Ilyen („szűkítő”) lépés csak külön migrációban, a régi kód kivezetése után, kifejezett jelöléssel:
  //   -- webshop:contract-migration approved-by=<név> date=<YYYY-MM-DD>
  const BREAKING: Array<[string, RegExp]> = [
    ["DROP TABLE/COLUMN/SCHEMA/TYPE", /\bDROP\s+(TABLE|COLUMN|SCHEMA|DATABASE|TYPE)\b/i],
    ["RENAME", /\bRENAME\b/i],
    ["oszloptípus módosítása", /ALTER\s+COLUMN\s+"?\w+"?\s+(SET\s+DATA\s+)?TYPE\b/i],
    ["SET NOT NULL", /\bSET\s+NOT\s+NULL\b/i],
    ["NOT NULL oszlop alapérték nélkül", /ADD\s+COLUMN\s+"?\w+"?\s+[\w()[\], ]+?\s+NOT\s+NULL(?![^,;]*DEFAULT)/i],
    ["adattörlés", /\b(TRUNCATE|DELETE\s+FROM)\b/i],
  ];
  const dirs = readdirSync("prisma/migrations", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  it("verziózott mappák, legalább egy migráció", () => {
    expect(dirs.length).toBeGreaterThanOrEqual(1);
    for (const d of dirs) expect(d).toMatch(/^\d{14}_[a-z0-9_]+$/);
  });
  it.each(dirs)("%s: nincs visszafelé nem kompatibilis lépés (vagy jóváhagyott szűkítő migráció)", (d) => {
    const sql = read(`prisma/migrations/${d}/migration.sql`);
    if (/^-- webshop:contract-migration approved-by=\S+ date=\d{4}-\d{2}-\d{2}/m.test(sql)) return;
    for (const [name, re] of BREAKING) expect(re.test(sql), `${d}: ${name}`).toBe(false);
  });
  it("a szabályok tényleg kiszűrik a törő lépéseket", () => {
    const bad = ['ALTER TABLE "User" DROP COLUMN "name";', 'ALTER TABLE "User" RENAME COLUMN "a" TO "b";', 'ALTER TABLE "User" ALTER COLUMN "a" SET NOT NULL;', 'ALTER TABLE "User" ADD COLUMN "x" TEXT NOT NULL;', 'ALTER TABLE "User" ALTER COLUMN "a" TYPE integer;', 'DELETE FROM "User";'];
    for (const sql of bad) expect(BREAKING.some(([, re]) => re.test(sql)), sql).toBe(true);
    const ok = ['ALTER TABLE "User" ADD COLUMN "x" TEXT;', 'ALTER TABLE "User" ADD COLUMN "x" INTEGER NOT NULL DEFAULT 0;', 'CREATE INDEX "i" ON "User"("x");'];
    for (const sql of ok) expect(BREAKING.some(([, re]) => re.test(sql)), sql).toBe(false);
  });
});

describe(".env példafájlok", () => {
  it("a staging-sablon nem tartalmaz valódi titkot, minden titok helyén csere-jelölő", () => {
    const tpl = read(".env.staging.example");
    for (const k of ["SESSION_SECRET", "PAYMENT_WEBHOOK_SECRET", "MFA_ENCRYPTION_KEY", "STAGING_BASIC_AUTH", "DEMO_ACCOUNT_PASSWORD", "S3_SECRET_ACCESS_KEY", "DATABASE_URL"]) {
      const line = tpl.split("\n").find((l) => l.startsWith(`${k}=`));
      expect(line, k).toBeDefined();
      expect(line, k).toMatch(/<[^>]+>|\$\{\{/); // <generált-érték> vagy Railway referencia-változó
    }
    expect(tpl).toMatch(/^APP_ENV="staging"$/m);
    expect(tpl).toMatch(/^PAYMENT_PROVIDER="mock"$/m);
  });
});

describe("véletlen production-telepítés elleni őrök – telepítési útvonalak", () => {
  const workflows = readdirSync(".github/workflows").filter((f) => /\.ya?ml$/.test(f));
  it("GitHub Actions: egyetlen workflow sem telepít Railway-re, nincs Railway-token, és a CI csak kézzel indítható", () => {
    for (const f of workflows) {
      const y = read(`.github/workflows/${f}`);
      expect(y, f).not.toMatch(/railway|RAILWAY_TOKEN|RAILWAY_API_TOKEN|railwayapp\//i);
    }
    const ci = read(".github/workflows/ci.yml");
    const on = ci.slice(ci.indexOf("\non:") + 1).split(/\n(?=\S)/)[0];
    expect(on.trim()).toBe("on:\n  workflow_dispatch:");
  });
  it("a repóban nincs Railway CLI-hívás (up / deploy / config apply / redeploy) szkriptben vagy npm-parancsban", () => {
    const scripts = Object.values(JSON.parse(read("package.json")).scripts as Record<string, string>).join("\n");
    expect(scripts).not.toMatch(/\brailway\s+(up|deploy|redeploy|config\s+apply|link|environment)/);
    for (const f of ["docker/predeploy.sh", ...readdirSync("scripts/ops").map((x) => `scripts/ops/${x}`), "scripts/verify.ts"])
      expect(read(f), f).not.toMatch(/\brailway\s+(up|deploy|redeploy|config\s+apply)\b/);
  });
  it("preDeploy: production-migráció csak PRODUCTION_LAUNCH_APPROVED=true mellett; a Railway-környezet neve = APP_ENV", () => {
    const sh = read("docker/predeploy.sh");
    expect(sh).toMatch(/"\$APP_ENV" = "production" \] && \[ "\$\{PRODUCTION_LAUNCH_APPROVED:-\}" != "true" \]/);
    expect(sh).toMatch(/"\$RAILWAY_ENVIRONMENT_NAME" != "\$APP_ENV"/);
  });
});

describe("függőség-audit kivételek (security/audit-exceptions.json)", () => {
  const { exceptions } = JSON.parse(readFileSync("security/audit-exceptions.json", "utf8")) as { exceptions: Array<Record<string, string>> };
  it("minden kivételnek van azonosítója, indoka, kockázatcsökkentése, terve és felülvizsgálati határideje (legfeljebb 1 év)", () => {
    expect(exceptions.length).toBeGreaterThan(0);
    const max = new Date(Date.now() + 366 * 864e5).toISOString().slice(0, 10);
    for (const e of exceptions) {
      expect(e.id, JSON.stringify(e)).toMatch(/^GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/);
      for (const k of ["module", "severity", "reason", "mitigation", "plan"]) expect(e[k]?.length, `${e.id}.${k}`).toBeGreaterThan(5 * (k === "severity" || k === "module" ? 0 : 1));
      expect(e.reviewBy, e.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.reviewBy <= max, `${e.id}: a felülvizsgálat legfeljebb 1 évre halasztható`).toBe(true);
    }
  });
  it("az ellenőrző szkript npm-parancsként elérhető", () => {
    expect(JSON.parse(readFileSync("package.json", "utf8")).scripts["audit:check"]).toBe("node scripts/ops/audit-check.mjs");
  });
});
