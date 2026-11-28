/**
 * Induláskori adatbázis ↔ környezet ellenőrzés (az indító szkript és az instrumentation is futtatja).
 * Visszaad egy hibaüzenetet, ha a környezet nem futhat ezen az adatbázison; null = rendben
 * (vagy az adatbázis nem érhető el – ezt a /api/health jelzi, a Railway nem élesíti a verziót).
 */
import type { PrismaClient } from "@prisma/client";
import { appEnv, dataClassIssue, DB_ENV_MARKER_KEY, type Env } from "@/config/runtime";
import { log } from "./log";

export async function databaseEnvironmentIssue(db: PrismaClient, env: Env = process.env): Promise<string | null> {
  const target = appEnv(env);
  try {
    const marker = await db.setting.findUnique({ where: { key: DB_ENV_MARKER_KEY } });
    const demoAccounts = target === "production" ? await db.user.count({ where: { email: { endsWith: "@demo.webshop.test" } } }) : 0;
    return dataClassIssue(target, typeof marker?.value === "string" ? marker.value : null, demoAccounts > 0);
  } catch (e) {
    log.error("database check failed at startup", { error: e });
    return null;
  }
}
