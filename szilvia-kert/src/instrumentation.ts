export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const { configIssues } = await import("@/server/env");
  const { log } = await import("@/server/log");
  for (const issue of configIssues()) log.warn(`konfiguráció: ${issue}`);
}
