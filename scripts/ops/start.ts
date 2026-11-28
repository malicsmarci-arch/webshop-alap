/**
 * A konténer belépési pontja (Dockerfile CMD): a Next.js standalone szerver ELŐTT
 * ellenőrzi a telepítési konfigurációt. Hibás konfigurációval a folyamat azonnal,
 * 1-es kóddal kilép – a Railway healthcheck így biztosan elbukik, a régi verzió fut tovább.
 * (A Next.js instrumentation ugyanezt + az adatbázis-ellenőrzést is elvégzi – mélységi védelem.)
 */
import { deploymentConfigIssues, appEnv } from "../../src/config/runtime";
import { log } from "../../src/server/log";
import { databaseEnvironmentIssue } from "../../src/server/startup-checks";
import { installShutdownHandlers } from "../../src/server/lifecycle";

const issues = deploymentConfigIssues(process.env);
if (issues.length) {
  log.error("startup refused: invalid deployment configuration", { appEnv: appEnv(), issues });
  process.exit(1);
}
if (process.env.NODE_ENV === "production") {
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  const problem = await databaseEnvironmentIssue(db);
  await db.$disconnect();
  if (problem) {
    log.error("startup refused: database/environment mismatch", { appEnv: appEnv(), problem });
    process.exit(1);
  }
}
installShutdownHandlers();
// @ts-expect-error – a standalone build által generált fájl, csak az image-ben létezik
await import("../../server.js");
