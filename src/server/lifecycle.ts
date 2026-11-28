/**
 * Folyamat-életciklus: leállítás (SIGTERM) jelzése.
 *
 * A Next.js szerver SIGTERM-re már magától „gracefully” áll le (nem fogad új kapcsolatot,
 * megvárja a folyamatban lévő kéréseket, majd kilép). Mi ehhez hozzáadjuk:
 *  - strukturált naplót az indulásról és a leállításról;
 *  - a /api/health leállítás közben 503-at ad (a terheléselosztó ne küldjön új kérést);
 *  - kényszerített kilépést SHUTDOWN_TIMEOUT_MS után (alapértelmezés 25 s), ha egy kérés beragad.
 */
import { log } from "./log";

const g = globalThis as unknown as { __webshopLifecycle?: { shuttingDown: boolean; startedAt: number; installed: boolean } };
const state = (g.__webshopLifecycle ??= { shuttingDown: false, startedAt: Date.now(), installed: false });

export function isShuttingDown(): boolean {
  return state.shuttingDown;
}

export function uptimeSeconds(): number {
  return Math.round((Date.now() - state.startedAt) / 1000);
}

export function installShutdownHandlers(onShutdown?: () => Promise<void> | void): void {
  if (state.installed) return;
  state.installed = true;
  const timeoutMs = Number(process.env.SHUTDOWN_TIMEOUT_MS ?? 25_000);
  const handler = (signal: NodeJS.Signals) => {
    if (state.shuttingDown) return;
    state.shuttingDown = true;
    log.info("shutdown started", { signal, uptimeSeconds: uptimeSeconds(), timeoutMs });
    const t = setTimeout(() => {
      log.error("shutdown timeout – forced exit", { timeoutMs });
      process.exit(1);
    }, timeoutMs);
    t.unref();
    void Promise.resolve(onShutdown?.()).catch((e) => log.error("shutdown hook failed", { error: e }));
  };
  process.once("SIGTERM", handler);
  process.once("SIGINT", handler);
  process.once("exit", (code) => log.info("process exit", { code, uptimeSeconds: uptimeSeconds() }));
}
