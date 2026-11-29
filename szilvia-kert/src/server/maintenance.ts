import "server-only";
import { db } from "./db";
import { log } from "./log";
import { cleanupOrphanPhotos, purgeExpiredQuotes, retryFailedNotifications } from "./quotes";

const INTERVAL_MS = 15 * 60_000;

/** Egy karbantartási kör. Minden lépés önállóan hibatűrő: az egyik hibája nem akasztja meg a többit. */
export async function runMaintenance(now = new Date()): Promise<{ orphans: number; retried: number; purged: number }> {
  const step = async <T>(name: string, fallback: T, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      log.error(`karbantartás: ${name} sikertelen`, { error: e });
      return fallback;
    }
  };
  // félbehagyott kitöltések fotói (48 óra után) – az adatkezelési tájékoztató ígérete
  const orphans = await step("gazdátlan fotók törlése", 0, () => cleanupOrphanPhotos(now));
  // elakadt e-mailek újraküldése
  const retried = await step("e-mail-újrapróbálás", 0, () => retryFailedNotifications(now));
  // a megőrzési időn túli ajánlatkérések törlése (ha be van állítva)
  const purged = await step("lejárt ajánlatkérések törlése", 0, () => purgeExpiredQuotes(now));
  // lejárt kérésfékező számlálók (IP-címet tartalmaznak) és lejárt munkamenetek
  await step("lejárt számlálók törlése", null, () => db.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: now } } }).then(() => null));
  await step("lejárt munkamenetek törlése", null, () => db.adminSession.deleteMany({ where: { expiresAt: { lt: now } } }).then(() => null));
  if (orphans || retried || purged) log.info("karbantartás lefutott", { orphans, retried, purged });
  return { orphans, retried, purged };
}

/**
 * Időzített karbantartás a szerverfolyamaton belül (15 percenként) – külön ütemező szolgáltatás nélkül.
 * Több példány esetén mindegyik futtatja; a lépések ismételhetők, így ez nem okoz hibát.
 */
export function startMaintenance(): void {
  const g = globalThis as unknown as { kertMaintenance?: NodeJS.Timeout };
  if (g.kertMaintenance) return;
  g.kertMaintenance = setInterval(() => void runMaintenance(), INTERVAL_MS);
  g.kertMaintenance.unref();
  // az első kör röviddel indulás után, hogy újraindítás után se várjon negyedórát az elakadt levél
  setTimeout(() => void runMaintenance(), 30_000).unref();
}
