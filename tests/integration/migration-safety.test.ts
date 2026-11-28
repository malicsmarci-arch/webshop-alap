/**
 * Migrációs biztonság – a VALÓDI docker/predeploy.sh, a valódi Prisma CLI és valódi PostgreSQL
 * ideiglenes adatbázisokon (a fejlesztői és a tesztadatbázist nem érinti).
 *
 * Ellenőrzött viselkedés:
 *  - idempotencia és párhuzamos futás (advisory lock);
 *  - hibás migráció: a telepítés megszakad, a korábbi adat érintetlen, a hibás migráció a Prisma
 *    nyilvántartásában „sikertelen” marad, a következő telepítés is megáll (P3009) – nincs automatikus
 *    feloldás vagy reset; kézi helyreállítás `migrate resolve --rolled-back` után;
 *  - zárra váró DDL: lock_timeout miatt gyorsan elbukik, és a zár felengedése után sem fut le „később”;
 *  - folyamat-időkorlát (MIGRATE_TIMEOUT_SECONDS);
 *  - demó seed --if-empty: üresre tölt, kész adatbázist kihagy, részben feltöltöttet NEM töröl;
 *  - visszafelé kompatibilitás: bővítő migráció után a régi Prisma kliens változatlanul működik.
 */
import { afterAll, describe, expect, it } from "vitest";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const base = (process.env.DATABASE_URL ?? "").split("?")[0];
const withDb = (name: string) => { const u = new URL(base); u.pathname = `/${name}`; return u.toString(); };
const admin = withDb("postgres");
const psql = (url: string, sql: string) => execFileSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-tAc", sql], { encoding: "utf8" }).trim();
const created: string[] = [];
const tmpRoots: string[] = [];

function freshDb(tag: string): string {
  const name = `webshop_migdrill_${tag}_${process.pid}_${Date.now() % 100000}`;
  psql(admin, `CREATE DATABASE "${name}"`);
  created.push(name);
  return withDb(name);
}

/** a repo prisma/ könyvtárának másolata + opcionális extra migrációk */
function schemaDir(extra: Record<string, string> = {}): string {
  const root = mkdtempSync(path.join(tmpdir(), "ws-mig-"));
  tmpRoots.push(root);
  cpSync("prisma/schema.prisma", path.join(root, "schema.prisma"));
  cpSync("prisma/migrations", path.join(root, "migrations"), { recursive: true });
  for (const [name, sql] of Object.entries(extra)) {
    mkdirSync(path.join(root, "migrations", name), { recursive: true });
    writeFileSync(path.join(root, "migrations", name, "migration.sql"), sql);
  }
  return path.join(root, "schema.prisma");
}

const prismaBin = path.resolve("node_modules/.bin/prisma");
const tsxBin = path.resolve("node_modules/.bin/tsx");
function predeploy(url: string, schema: string, env: Record<string, string> = {}, timeoutMs = 90_000): { code: number; out: string; ms: number } {
  const t0 = Date.now();
  const r = spawnSync("sh", ["docker/predeploy.sh"], {
    encoding: "utf8",
    timeout: timeoutMs,
    env: { NODE_ENV: "test", PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", APP_ENV: "staging", DATABASE_URL: url, PRISMA_BIN: prismaBin, PRISMA_SCHEMA_PATH: schema, PRISMA_HIDE_UPDATE_MESSAGE: "1", SEED_DEMO_IF_EMPTY: "false", ...env },
  });
  return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}`, ms: Date.now() - t0 };
}
const applied = (url: string) => psql(url, `SELECT string_agg(migration_name || ':' || (finished_at IS NOT NULL) || ':' || (rolled_back_at IS NOT NULL), ',' ORDER BY migration_name) FROM "_prisma_migrations"`);

afterAll(() => {
  for (const name of created) {
    try {
      psql(admin, `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${name}' AND pid <> pg_backend_pid()`);
      psql(admin, `DROP DATABASE IF EXISTS "${name}"`);
    } catch { /* takarítás */ }
  }
  for (const r of tmpRoots) rmSync(r, { recursive: true, force: true });
});

describe("pre-deploy migráció – idempotencia és párhuzamosság", () => {
  it("kétszer egymás után: második futás nem változtat semmit", () => {
    const url = freshDb("idem");
    const schema = schemaDir();
    const a = predeploy(url, schema);
    expect(a.code, a.out).toBe(0);
    const after1 = applied(url);
    const b = predeploy(url, schema);
    expect(b.code, b.out).toBe(0);
    expect(b.out).toMatch(/No pending migrations to apply/);
    expect(applied(url)).toBe(after1);
    expect(after1.split(",").every((m) => m.endsWith(":true:false"))).toBe(true);
  });

  it("két párhuzamos telepítés (advisory lock): mindkettő sikeres, minden migráció pontosan egyszer", async () => {
    const url = freshDb("conc");
    const schema = schemaDir();
    const run = () => new Promise<number>((resolve) => {
      const p = spawn("sh", ["docker/predeploy.sh"], { env: { NODE_ENV: "test", PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", APP_ENV: "staging", DATABASE_URL: url, PRISMA_BIN: prismaBin, PRISMA_SCHEMA_PATH: schema, PRISMA_HIDE_UPDATE_MESSAGE: "1" } });
      p.on("close", (c) => resolve(c ?? -1));
    });
    const codes = await Promise.all([run(), run()]);
    expect(codes).toEqual([0, 0]);
    expect(Number(psql(url, `SELECT count(*) - count(DISTINCT migration_name) FROM "_prisma_migrations"`))).toBe(0);
  }, 120_000);
});

describe("pre-deploy migráció – hiba, időkorlát, helyreállítás", () => {
  it("hibás migráció: telepítés megáll, a meglévő adat érintetlen, a következő telepítés is megáll (nincs automatikus feloldás)", () => {
    const url = freshDb("fail");
    expect(predeploy(url, schemaDir()).code).toBe(0);
    psql(url, `INSERT INTO "Setting"(key, value, "updatedAt") VALUES ('drill.marker', '"megmarad"', now())`);
    const broken = schemaDir({ "29990101000000_drill_failing": `CREATE TABLE "DrillPartial" (id integer);\nSELECT 1/0;\n` });
    const r = predeploy(url, broken);
    expect(r.code).not.toBe(0);
    expect(r.out).toMatch(/migrate deploy: failed/);
    expect(psql(url, `SELECT value::text FROM "Setting" WHERE key = 'drill.marker'`)).toBe('"megmarad"');
    expect(applied(url)).toMatch(/29990101000000_drill_failing:false:false/); // sikertelenként nyilvántartva
    // a Prisma a migrációs szkriptet tranzakcióban futtatja → a hibás migráció félig sem marad az adatbázisban
    expect(psql(url, `SELECT count(*) FROM pg_tables WHERE tablename = 'DrillPartial'`)).toBe("0");
    const again = predeploy(url, broken);
    expect(again.code).not.toBe(0);
    expect(again.out).toMatch(/P3009/);
    // kézi helyreállítás: a hibás migráció javítása/eltávolítása + resolve --rolled-back, majd újra telepítés
    execFileSync(prismaBin, ["migrate", "resolve", "--rolled-back", "29990101000000_drill_failing", "--schema", broken], { env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" }, stdio: "pipe" });
    expect(predeploy(url, schemaDir()).code).toBe(0);
    expect(applied(url)).toMatch(/29990101000000_drill_failing:false:true/);
  }, 120_000);

  it("zárra váró DDL: lock_timeout miatt gyorsan elbukik, és a zár felengedése után sem fut le", async () => {
    const url = freshDb("lock");
    expect(predeploy(url, schemaDir()).code).toBe(0);
    const holder = spawn("psql", [url, "-c", `BEGIN; LOCK TABLE "Setting" IN ACCESS EXCLUSIVE MODE; SELECT pg_sleep(25); COMMIT;`], { stdio: "ignore" });
    await new Promise((r) => setTimeout(r, 1500));
    try {
      const r = predeploy(url, schemaDir({ "29990102000000_drill_lock": `ALTER TABLE "Setting" ADD COLUMN "drillCol" integer;\n` }), { MIGRATE_LOCK_TIMEOUT: "2s" });
      expect(r.code).not.toBe(0);
      expect(r.out).toMatch(/lock timeout/i);
      expect(r.ms).toBeLessThan(20_000);
    } finally {
      holder.kill("SIGTERM");
    }
    await new Promise((r) => setTimeout(r, 1500));
    expect(psql(url, `SELECT count(*) FROM information_schema.columns WHERE table_name = 'Setting' AND column_name = 'drillCol'`)).toBe("0");
  }, 90_000);

  it("folyamat-időkorlát: a túl hosszú migráció megszakad (124), a telepítés nem indul", () => {
    const url = freshDb("tmo");
    expect(predeploy(url, schemaDir()).code).toBe(0);
    const r = predeploy(url, schemaDir({ "29990103000000_drill_slow": `SELECT pg_sleep(30);\n` }), { MIGRATE_TIMEOUT_SECONDS: "3" });
    expect(r.code).toBe(124);
    expect(r.out).toMatch(/timed out after 3s/);
    expect(r.ms).toBeLessThan(25_000);
  }, 60_000);
});

describe("demó seed --if-empty (telepítési mód) – soha nem töröl", () => {
  it("üresre tölt, kész adatbázist kihagy, részben feltöltöttnél hibát ad és nem töröl", () => {
    const url = freshDb("seed");
    const schema = schemaDir();
    const seedEnv = { SEED_DEMO_IF_EMPTY: "true", SEED_BIN: `${tsxBin} prisma/seed.ts`, DEMO_ACCOUNT_PASSWORD: "Migracios-Proba-Jelszo-2026" };
    const first = predeploy(url, schema, seedEnv, 180_000);
    expect(first.code, first.out).toBe(0);
    expect(first.out).toMatch(/Demó adatok betöltve/);
    const users = psql(url, `SELECT count(*) FROM "User"`);
    const second = predeploy(url, schema, seedEnv, 120_000);
    expect(second.code, second.out).toBe(0);
    expect(second.out).toMatch(/kihagyva/);
    expect(psql(url, `SELECT count(*) FROM "User"`)).toBe(users);
    // megszakadt seed szimulálása: a befejezés-jelölő hiányzik, de van adat
    psql(url, `DELETE FROM "Setting" WHERE key = 'deployment.demoSeedCompletedAt'`);
    const partial = predeploy(url, schema, seedEnv, 120_000);
    expect(partial.code).not.toBe(0);
    expect(partial.out).toMatch(/Automatikus törlés nincs/);
    expect(psql(url, `SELECT count(*) FROM "User"`)).toBe(users);
  }, 300_000);
});

describe("visszafelé kompatibilitás (bővít, majd szűkít)", () => {
  it("bővítő migráció (új, NULL-ozható oszlop) után a régi Prisma kliens olvas és ír", async () => {
    const url = freshDb("compat");
    expect(predeploy(url, schemaDir({ "29990104000000_drill_expand": `ALTER TABLE "Setting" ADD COLUMN "drillNote" text;\n` })).code).toBe(0);
    const old = new PrismaClient({ datasources: { db: { url } } });
    try {
      await old.setting.create({ data: { key: "compat.check", value: 1 } });
      expect((await old.setting.findUnique({ where: { key: "compat.check" } }))?.value).toBe(1);
    } finally {
      await old.$disconnect();
    }
  }, 60_000);
});
