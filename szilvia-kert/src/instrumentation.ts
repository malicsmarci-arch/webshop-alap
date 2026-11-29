export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const { configIssues } = await import("@/server/env");
  const { log } = await import("@/server/log");
  for (const issue of configIssues()) log.warn(`konfiguráció: ${issue}`);
  // időzített karbantartás: gazdátlan fotók törlése, elakadt e-mailek újraküldése, lejárt számlálók törlése
  if (process.env.DATABASE_URL) (await import("@/server/maintenance")).startMaintenance();
}
