import { appEnv, LIVE_PROVIDERS, type Env } from "@/config/runtime";

/**
 * Valódi szolgáltatók végpontjai és bekapcsolási szabályai – „fail closed”.
 *
 * - **staging**: valódi szolgáltató nem választható (csak mock/dev-outbox) – ugyanaz, mint a
 *   telepítési konfiguráció-ellenőrzés; az adapter is megtagadja, ha valahogy mégis ide jutna.
 * - **production**: csak a hivatalos éles végpont, csak ha a szolgáltató szerepel a `LIVE_PROVIDERS`
 *   listában (JELENLEG ÜRES), és `PRODUCTION_LAUNCH_APPROVED=true`. Végpont-felülírás tilos.
 * - **development / test / local-demo**: a végpontot kifejezetten meg kell adni (`*_API_BASE`):
 *   helyi hamis szolgáltatói szerver (loopback), vagy a szolgáltató hivatalos teszt (sandbox) végpontja.
 *   Ahol nincs sandbox (Számlázz.hu), ott fejlesztésből csak a hamis szerver érhető el – valódi számla
 *   így nem keletkezhet véletlenül.
 */
export type ProviderKind = keyof typeof LIVE_PROVIDERS;
export type EndpointMode = "fake" | "sandbox" | "live";
export interface ProviderEndpoint {
  baseUrl: string;
  mode: EndpointMode;
}

interface Official {
  kind: ProviderKind;
  baseEnv: string;
  live: string;
  /** a hivatalos teszt-végpont; null = nincs (fejlesztésből csak hamis szerver) */
  sandbox: string | null;
  /** Brevo: nincs külön teszt-host, a nem éles küldés a hivatalos API-n „drop” módban megy */
  liveHostIsSandboxOutsideProduction?: boolean;
}

export const OFFICIAL_ENDPOINTS = {
  barion: { kind: "PAYMENT_PROVIDER", baseEnv: "BARION_API_BASE", live: "https://api.barion.com", sandbox: "https://api.test.barion.com" },
  szamlazzhu: { kind: "INVOICING_PROVIDER", baseEnv: "SZAMLAZZ_API_URL", live: "https://www.szamlazz.hu/szamla/", sandbox: null },
  brevo: { kind: "EMAIL_PROVIDER", baseEnv: "BREVO_API_BASE", live: "https://api.brevo.com/v3", sandbox: null, liveHostIsSandboxOutsideProduction: true },
} as const satisfies Record<string, Official>;
export type RealProvider = keyof typeof OFFICIAL_ENDPOINTS;

/** Barion fizetőoldal hostjai – a Start válaszában kapott átirányítás csak ide mutathat. */
export const BARION_GATEWAY_HOSTS: Record<Exclude<EndpointMode, "fake">, string[]> = {
  live: ["secure.barion.com"],
  sandbox: ["secure.test.barion.com"],
};

const trimSlash = (s: string) => s.replace(/\/+$/, "");

export function isLoopbackUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (u.protocol === "http:" || u.protocol === "https:") && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
  } catch {
    return false;
  }
}

export class ProviderPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderPolicyError";
  }
}

export function resolveEndpoint(provider: RealProvider, env: Env = process.env, liveProviders: typeof LIVE_PROVIDERS = LIVE_PROVIDERS): ProviderEndpoint {
  const o: Official = OFFICIAL_ENDPOINTS[provider];
  const target = appEnv(env);
  if (target === "staging") throw new ProviderPolicyError(`${provider}: staging környezetben valódi szolgáltató nem használható (csak mock).`);
  if (target === "production") {
    if (!liveProviders[o.kind].includes(provider)) throw new ProviderPolicyError(`${provider}: nincs élesre jóváhagyva (LIVE_PROVIDERS.${o.kind}).`);
    if (env.PRODUCTION_LAUNCH_APPROVED !== "true") throw new ProviderPolicyError(`${provider}: PRODUCTION_LAUNCH_APPROVED=true nélkül éles szolgáltató nem hívható.`);
    if (env[o.baseEnv]) throw new ProviderPolicyError(`${provider}: éles környezetben a végpont (${o.baseEnv}) nem írható felül.`);
    return { baseUrl: trimSlash(o.live), mode: "live" };
  }
  const base = env[o.baseEnv]?.trim();
  if (!base) throw new ProviderPolicyError(`${provider}: fejlesztésben a végpontot kifejezetten meg kell adni (${o.baseEnv}: helyi hamis szerver${o.sandbox ? " vagy " + o.sandbox : ""}).`);
  if (isLoopbackUrl(base)) return { baseUrl: trimSlash(base), mode: "fake" };
  if (o.sandbox && trimSlash(base) === trimSlash(o.sandbox)) return { baseUrl: trimSlash(o.sandbox), mode: "sandbox" };
  if (o.liveHostIsSandboxOutsideProduction && trimSlash(base) === trimSlash(o.live)) return { baseUrl: trimSlash(o.live), mode: "sandbox" };
  throw new ProviderPolicyError(`${provider}: a(z) ${o.baseEnv} végpont nem engedélyezett nem éles környezetben (csak helyi hamis szerver${o.sandbox ? " vagy " + o.sandbox : ""}).`);
}

export function requireProviderSecret(provider: RealProvider, name: string, env: Env = process.env): string {
  const v = env[name]?.trim();
  if (!v) throw new ProviderPolicyError(`${provider}: ${name} nincs beállítva.`);
  return v;
}
