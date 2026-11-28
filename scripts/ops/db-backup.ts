/**
 * Logikai adatbázis-mentés és helyreállítási próba (pg_dump / pg_restore).
 *
 *   pnpm db:backup                     mentés: DATABASE_URL → backups/<db>-<időbélyeg>.dump (+ .sha256, .json)
 *   pnpm db:restore-drill              mentés + visszaállítás egy ÚJ, ideiglenes adatbázisba + ellenőrzés + törlés
 *   pnpm db:restore-drill --from-file backups/x.dump   meglévő mentés visszaállítási próbája
 *   … --keep                           az ideiglenes adatbázis megtartása vizsgálatra
 *
 * Konzisztencia: a mentés egy REPEATABLE READ tranzakció exportált pillanatképéből készül
 * (`pg_dump --snapshot`), és a táblánkénti sorszámot meg a migrációs listát ugyanebből a
 * pillanatképből rögzítjük a `.json` metaadatba. A próba ehhez – nem az élő, azóta változó
 * forráshoz – hasonlít.
 *
 * Ellenőrzés a próbánál: a `.sha256` fájlban rögzített ellenőrzőösszeg egyezik a mentésével;
 * minden tábla sorszáma és a Prisma-migrációk listája egyezik a mentéskori adatokkal.
 *
 * Kapcsolat: a Prisma-specifikus URL-paramétereket elhagyjuk, a TLS-beállításokat (sslmode…)
 * megtartjuk. Kliens: `PG_BIN_DIR` (pl. /usr/lib/postgresql/18/bin); ha a pg_dump régebbi a
 * szervernél, a mentés el sem indul.
 *
 * Biztonság: a forrásadatbázist CSAK olvassa. A visszaállítás kizárólag egy most létrehozott,
 * `_restore_drill_` nevű adatbázisba történhet – meglévő adatbázist soha nem ír felül.
 * A mentések (backups/) gitignore-oltak; production mentést titkosítva, a platformon kívül kell tárolni.
 */
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { clientServerIssue, libpqUrl, redactUrl, withDatabase } from "../../src/config/db-url";

const args = process.argv.slice(2);
const mode = args.includes("--drill") ? "drill" : "backup";
const fromFile = args.includes("--from-file") ? args[args.indexOf("--from-file") + 1] : null;
const keep = args.includes("--keep");
const outDir = process.env.BACKUP_DIR ?? "backups";

function envFile(): Record<string, string> {
  try {
    return Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
  } catch {
    return {};
  }
}
const rawSource = process.env.BACKUP_DATABASE_URL ?? process.env.DATABASE_URL ?? envFile().DATABASE_URL ?? "";
if (!rawSource) throw new Error("BACKUP_DATABASE_URL / DATABASE_URL hiányzik.");
const source = libpqUrl(rawSource);

const bin = (name: string) => (process.env.PG_BIN_DIR ? path.join(process.env.PG_BIN_DIR, name) : name);
const psql = (url: string, sql: string) => execFileSync(bin("psql"), [url, "-v", "ON_ERROR_STOP=1", "-tAc", sql], { encoding: "utf8" }).trim();
const secs = (t0: number) => Math.round((Date.now() - t0) / 100) / 10;
const sha256Of = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
const qi = (s: string) => `"${s.replace(/"/g, '""')}"`;

function run(cmd: string, argv: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { stdio: "inherit" });
    p.on("error", reject);
    p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(cmd)} kilépési kód: ${code}`))));
  });
}

interface Meta {
  source: string;
  createdAt: string;
  bytes: number;
  sha256: string;
  pgDump: string;
  serverVersionNum: number;
  schema: string;
  tableCounts: Record<string, number>;
  migrations: string[];
}

type Q = { $queryRawUnsafe<T = unknown>(sql: string, ...v: unknown[]): Promise<T> };
async function snapshotState(q: Q, schema: string) {
  const tables = await q.$queryRawUnsafe<Array<{ t: string }>>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = $1 ORDER BY 1`, schema);
  const tableCounts: Record<string, number> = {};
  for (const { t } of tables) {
    const [r] = await q.$queryRawUnsafe<Array<{ n: bigint }>>(`SELECT count(*) AS n FROM ${qi(schema)}.${qi(t)}`);
    tableCounts[t] = Number(r.n);
  }
  const hasMig = tables.some((t) => t.t === "_prisma_migrations");
  const migrations = hasMig ? (await q.$queryRawUnsafe<Array<{ m: string }>>(`SELECT migration_name AS m FROM ${qi(schema)}."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY 1`)).map((r) => r.m) : [];
  return { tableCounts, migrations };
}

async function dump(): Promise<{ file: string; meta: Meta; seconds: number }> {
  const pgDumpVersion = execFileSync(bin("pg_dump"), ["--version"], { encoding: "utf8" }).trim();
  const serverVersionNum = Number(psql(source.url, "SHOW server_version_num"));
  const issue = clientServerIssue(pgDumpVersion, serverVersionNum);
  if (issue) throw new Error(issue);

  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(outDir, `${source.database}-${stamp}.dump`);
  const t0 = Date.now();
  const prisma = new PrismaClient({ datasourceUrl: rawSource });
  let state: Awaited<ReturnType<typeof snapshotState>>;
  try {
    state = await prisma.$transaction(
      async (tx) => {
        const [{ id }] = await tx.$queryRawUnsafe<Array<{ id: string }>>("SELECT pg_export_snapshot() AS id");
        const s = await snapshotState(tx, source.schema);
        // -Fc: tömörített, egyedi formátum; tulajdonos/jogosultság nélkül hordozható; ugyanaz a pillanatkép
        await run(bin("pg_dump"), ["--format=custom", "--no-owner", "--no-privileges", ...(source.schema === "public" ? [] : [`--schema=${source.schema}`]), `--snapshot=${id}`, "--file", file, source.url]);
        return s;
      },
      { isolationLevel: "RepeatableRead", timeout: 6 * 3600_000, maxWait: 30_000 },
    );
  } finally {
    await prisma.$disconnect();
  }
  const sha256 = sha256Of(file);
  const meta: Meta = { source: redactUrl(source.url), createdAt: new Date().toISOString(), bytes: statSync(file).size, sha256, pgDump: pgDumpVersion, serverVersionNum, schema: source.schema, ...state };
  writeFileSync(`${file}.sha256`, `${sha256}  ${path.basename(file)}\n`);
  writeFileSync(`${file}.json`, JSON.stringify(meta, null, 2));
  return { file, meta, seconds: secs(t0) };
}

/** Meglévő mentés: a rögzített ellenőrzőösszeg és metaadat beolvasása (hiányzó fájl = hiba). */
function existing(file: string): { file: string; meta: Meta; recordedSha: string | null; seconds: number } {
  const metaFile = `${file}.json`;
  if (!existsSync(metaFile)) throw new Error(`Hiányzó metaadat: ${metaFile} – a próba ehhez hasonlít.`);
  const meta = JSON.parse(readFileSync(metaFile, "utf8")) as Meta;
  const shaFile = `${file}.sha256`;
  const recordedSha = existsSync(shaFile) ? readFileSync(shaFile, "utf8").trim().split(/\s+/)[0] : null;
  return { file, meta, recordedSha, seconds: 0 };
}

async function main() {
  if (mode === "backup") {
    const b = await dump();
    const rows = Object.values(b.meta.tableCounts).reduce((a, c) => a + c, 0);
    console.log(`✔ Mentés kész: ${b.file} (${(b.meta.bytes / 1024).toFixed(0)} KiB, ${b.seconds} s, ${Object.keys(b.meta.tableCounts).length} tábla, ${rows} sor)\n  sha256 ${b.meta.sha256}`);
    return;
  }
  const t0 = Date.now();
  const backup = fromFile ? existing(fromFile) : { ...(await dump()), recordedSha: null as string | null };
  const results: Array<[string, boolean, string]> = [];
  const actualSha = sha256Of(backup.file);
  const recorded = fromFile ? backup.recordedSha : backup.meta.sha256;
  results.push(["Ellenőrzőösszeg egyezik a rögzítettel", !!recorded && recorded === actualSha && backup.meta.sha256 === actualSha, recorded ? `${actualSha.slice(0, 16)}…` : "hiányzó .sha256 fájl"]);
  if (!results[0][1]) {
    for (const [n, ok, d] of results) console.log(`${ok ? "✔" : "✘"} ${n} – ${d}`);
    console.log("✘ A mentés sérült vagy nem az, aminek a metaadat mondja – visszaállítás nem indul.");
    process.exit(1);
  }

  const scratch = `${source.database.slice(0, 30)}_restore_drill_${Date.now()}`;
  if (!/_restore_drill_\d+$/.test(scratch) || scratch === source.database) throw new Error("Biztonsági hiba: a célnév nem ideiglenes próba-adatbázis.");
  const scratchUrl = withDatabase(source.url, scratch);
  const admin = withDatabase(source.url, "postgres");
  psql(admin, `CREATE DATABASE ${qi(scratch)}`);
  try {
    const tr = Date.now();
    await run(bin("pg_restore"), ["--no-owner", "--no-privileges", "--exit-on-error", "--dbname", scratchUrl, backup.file]);
    const restoreSeconds = secs(tr);
    const scratchPrisma = new PrismaClient({ datasourceUrl: `${scratchUrl}${scratchUrl.includes("?") ? "&" : "?"}schema=${encodeURIComponent(backup.meta.schema)}` });
    let actual: Awaited<ReturnType<typeof snapshotState>>;
    try {
      actual = await snapshotState(scratchPrisma, backup.meta.schema);
    } finally {
      await scratchPrisma.$disconnect();
    }
    const expected = backup.meta.tableCounts;
    const diff = Object.keys({ ...expected, ...actual.tableCounts }).filter((t) => expected[t] !== actual.tableCounts[t]);
    const total = Object.values(actual.tableCounts).reduce((a, b) => a + b, 0);
    results.push(["Minden tábla sorszáma = mentéskori", diff.length === 0, diff.length ? `eltérés: ${diff.join(", ")}` : `${Object.keys(actual.tableCounts).length} tábla, ${total} sor`]);
    results.push(["Prisma-migrációk = mentéskori", actual.migrations.join(",") === backup.meta.migrations.join(","), `${actual.migrations.length} migráció`]);
    results.push(["Visszaállítási idő (RTO-becslés)", true, `mentés ${backup.seconds} s · visszaállítás ${restoreSeconds} s · összesen ${secs(t0)} s · ${(backup.meta.bytes / 1024).toFixed(0)} KiB`]);
  } finally {
    if (!keep) psql(admin, `DROP DATABASE IF EXISTS ${qi(scratch)}`);
  }
  for (const [n, ok, d] of results) console.log(`${ok ? "✔" : "✘"} ${n} – ${d}`);
  console.log(keep ? `ℹ Ideiglenes adatbázis megtartva: ${scratch}` : "✔ Ideiglenes adatbázis törölve");
  mkdirSync(".verify", { recursive: true });
  writeFileSync(".verify/restore-drill.json", JSON.stringify({ at: new Date().toISOString(), source: redactUrl(source.url), backup: backup.file, results }, null, 2));
  process.exit(results.every((r) => r[1]) ? 0 : 1);
}

main().catch((e) => {
  console.error(`✘ ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
