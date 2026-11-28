/**
 * Ütemezett outbox-futtató (Railway cron szolgáltatás, `dist/ops/outbox-run.mjs`).
 *
 * Lefuttatja az esedékes fizetés utáni feladatokat (számla, visszaigazoló e-mail), majd kilép.
 * A webes szolgáltatás alvó (serverless) módja ettől független: a futtató csak az adatbázist éri el.
 *
 * Biztonság (fail closed):
 * - csak telepített környezetben, és ha az APP_ENV egyezik a Railway-környezet nevével;
 * - productionben csak PRODUCTION_LAUNCH_APPROVED=true és élesre engedélyezett szolgáltatók mellett;
 * - az adatbázis adatosztály-jelölése egyezik a környezettel (ugyanaz az ellenőrzés, mint a webnél).
 * Kilépési kód: 0 = lefutott (a feladatok egyenként hibázhatnak, újrapróbálódnak), 1 = megtagadva / hiba.
 */
import { appEnv, workerConfigIssues } from "../../src/config/runtime";
import { log } from "../../src/server/log";

// A levelek linkjeihez a web kanonikus címe kell; a cron szolgáltatásnak nincs saját domainje.
if (!process.env.APP_URL && process.env.WEB_PUBLIC_DOMAIN) process.env.APP_URL = `https://${process.env.WEB_PUBLIC_DOMAIN}`;

const issues = workerConfigIssues(process.env);
if (issues.length) {
  log.error("outbox worker refused: invalid configuration", { appEnv: appEnv(), issues });
  process.exit(1);
}

const { PrismaClient } = await import("@prisma/client");
const { databaseEnvironmentIssue } = await import("../../src/server/startup-checks");
const check = new PrismaClient();
const problem = await databaseEnvironmentIssue(check);
await check.$disconnect();
if (problem) {
  log.error("outbox worker refused: database/environment mismatch", { appEnv: appEnv(), problem });
  process.exit(1);
}

const { runDueJobs, outboxHealth } = await import("../../src/server/services/outbox");
const { reconcilePendingPayments } = await import("../../src/server/services/payments");
const { db } = await import("../../src/server/db");
const t0 = Date.now();
try {
  // elmaradt fizetési visszahívások pótlása (csak lekérdezhető szolgáltatónál; mocknál no-op)
  const payments = await reconcilePendingPayments({ limit: 50 });
  const r = await runDueJobs(100);
  const h = await outboxHealth();
  log[h.dead > 0 ? "warn" : "info"]("outbox worker run", { ...r, ...h, payments, ms: Date.now() - t0 });
  await db.$disconnect();
  process.exit(0);
} catch (e) {
  log.error("outbox worker failed", { error: e });
  await db.$disconnect().catch(() => {});
  process.exit(1);
}
