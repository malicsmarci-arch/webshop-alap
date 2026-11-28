/**
 * Szerverindításkor fut (Next.js instrumentation, csak Node.js futtatókörnyezetben).
 *  1. Telepítési konfiguráció ellenőrzése (src/config/runtime.ts) – hibával a szerver NEM indul el:
 *     mock fizetés élesben, staging hozzáférés-védelem nélkül, gyenge titok, hiányzó volume stb.
 *  2. Adatbázis ↔ környezet ellenőrzés: production nem indul demóadatbázison, staging nem
 *     csatlakozhat production-jelölésű adatbázishoz.
 *  3. Leállítás-kezelés és strukturált indulási napló (titkokból csak rövid ujjlenyomat).
 */
import { createHash } from "node:crypto";

export async function registerNode() {
  if (process.env.NODE_ENV !== "production") return;
  const { deploymentConfigIssues, appEnv, isDemoEnv, accessMode, storageDriver, resolveAppUrl } = await import("@/config/runtime");
  const { log } = await import("@/server/log");
  const { installShutdownHandlers } = await import("@/server/lifecycle");
  const env = process.env;
  const target = appEnv(env);

  const issues = deploymentConfigIssues(env);
  if (issues.length) {
    log.error("startup refused: invalid deployment configuration", { appEnv: target, issues });
    setTimeout(() => process.exit(1), 100); // standalone módban a Next nem lép ki magától
    throw new Error(`Hibás telepítési konfiguráció (${target}):\n - ${issues.join("\n - ")}`);
  }

  const { db } = await import("@/server/db");
  const { databaseEnvironmentIssue } = await import("@/server/startup-checks");
  const problem = await databaseEnvironmentIssue(db, env);
  if (problem) {
    log.error("startup refused: database/environment mismatch", { appEnv: target, problem });
    setTimeout(() => process.exit(1), 100);
    throw new Error(problem);
  }

  installShutdownHandlers();
  const fp = (k: string) => (env[k] ? createHash("sha256").update(env[k]!).digest("hex").slice(0, 8) : null);
  log.info("server starting", {
    appEnv: target,
    demo: isDemoEnv(env),
    access: accessMode(env),
    appUrl: resolveAppUrl(env),
    storage: storageDriver(env),
    node: process.version,
    // ujjlenyomat: így ellenőrizhető, hogy staging és production titka eltér – a titok maga nem kerül naplóba
    keyFingerprints: { session: fp("SESSION_SECRET"), webhook: fp("PAYMENT_WEBHOOK_SECRET") },
  });
  if (target === "local-demo") log.warn("DEMO_MODE=true – helyi demó, mock szolgáltatók; nem telepíthető");
  if (target === "staging") log.info("staging: mock integrations only, access gate enforced, noindex");
}
