import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

// A mentés-szkript valódi pg_dump / pg_restore futtatással, a tesztadatbázison.
const url = process.env.DATABASE_URL!; // a setup.ts a tesztadatbázisra állítja
const dir = mkdtempSync(path.join(tmpdir(), "webshop-backup-"));
const env = { ...process.env, BACKUP_DATABASE_URL: `${url}${url.includes("?") ? "&" : "?"}sslmode=prefer&connection_limit=2`, BACKUP_DIR: dir };
const run = (...args: string[]) => spawnSync("npx", ["tsx", "scripts/ops/db-backup.ts", ...args], { env, encoding: "utf8", timeout: 120_000 });
const admin = url.replace(/\/[^/?]+(\?|$)/, "/postgres$1").split("?")[0];
const drillDbs = () => execFileSync("psql", [admin, "-tAc", "SELECT count(*) FROM pg_database WHERE datname LIKE '%_restore_drill_%'"], { encoding: "utf8" }).trim();

describe("mentés és helyreállítási próba", () => {
  let dump = "";
  afterAll(() => expect(drillDbs()).toBe("0"));

  it("mentés: .dump + .sha256 + .json (mentéskori sorszámok és migrációk); TLS-paraméterrel", () => {
    const r = run();
    expect(r.status, r.stderr + r.stdout).toBe(0);
    dump = path.join(dir, readdirSync(dir).find((f) => f.endsWith(".dump"))!);
    const meta = JSON.parse(readFileSync(`${dump}.json`, "utf8"));
    expect(Object.keys(meta.tableCounts).length).toBeGreaterThan(20);
    expect(meta.migrations.length).toBeGreaterThanOrEqual(1);
    expect(new URL(meta.source).password).toMatch(/^(\*\*\*)?$/);
    expect(readFileSync(`${dump}.sha256`, "utf8").split(/\s+/)[0]).toBe(meta.sha256);
  });

  it("ép mentés visszaállítása: ellenőrzőösszeg, sorszám és migráció egyezik", () => {
    const r = run("--drill", "--from-file", dump);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toMatch(/✔ Minden tábla sorszáma = mentéskori/);
  });

  it("sérült mentés: a visszaállítás el sem indul", () => {
    const bad = path.join(dir, "serult.dump");
    copyFileSync(dump, bad);
    copyFileSync(`${dump}.json`, `${bad}.json`);
    copyFileSync(`${dump}.sha256`, `${bad}.sha256`);
    const buf = readFileSync(bad);
    buf[Math.floor(buf.length / 2)] ^= 0xff;
    writeFileSync(bad, buf);
    const r = run("--drill", "--from-file", bad);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/visszaállítás nem indul/);
  });

  it("hiányzó .sha256 vagy .json: hiba", () => {
    const noSha = path.join(dir, "nosha.dump");
    copyFileSync(dump, noSha);
    copyFileSync(`${dump}.json`, `${noSha}.json`);
    expect(run("--drill", "--from-file", noSha).status).toBe(1);
    const noMeta = path.join(dir, "nometa.dump");
    copyFileSync(dump, noMeta);
    expect(run("--drill", "--from-file", noMeta).status).toBe(1);
  });

  it("a mentéskori sorszámtól eltérő visszaállítás: hiba", () => {
    const m = path.join(dir, "meta.dump");
    copyFileSync(dump, m);
    copyFileSync(`${dump}.sha256`, `${m}.sha256`);
    const meta = JSON.parse(readFileSync(`${dump}.json`, "utf8"));
    meta.tableCounts.Order = (meta.tableCounts.Order ?? 0) + 1;
    writeFileSync(`${m}.json`, JSON.stringify(meta));
    const r = run("--drill", "--from-file", m);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/eltérés: Order/);
  });
});
