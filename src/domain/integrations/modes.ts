/**
 * Integrációs üzemmód-szabályok (tiszta logika).
 *
 * - LIVE: ebben a buildben SOHA nem kapcsolható – csak érvényes hitelesítő adatok,
 *   szerződés és írásos jóváhagyás után, külön kiadásban (fejlesztésben tiltott).
 * - SANDBOX: külső szolgáltatónál csak akkor, ha a szükséges környezeti változó be van állítva.
 * - MOCK: csak saját / szimulált megvalósításnál van értelme (külső szolgáltatónak nincs mockja).
 */
export type IntegrationMode = "DISABLED" | "MOCK" | "SANDBOX" | "LIVE";
export type ProviderOrigin = "local" | "mock" | "external";

export const MODE_LABEL: Record<IntegrationMode, string> = {
  DISABLED: "Kikapcsolva",
  MOCK: "Mock / helyi",
  SANDBOX: "Sandbox (teszt)",
  LIVE: "Éles (zárolva)",
};

export const LIVE_LOCKED_MESSAGE =
  "Az éles (LIVE) mód zárolva: csak érvényes hitelesítő adatok, szerződés és írásos jóváhagyás után, külön kiadásban kapcsolható be – fejlesztői környezetben nem.";

export interface ModeChangeInput {
  to: IntegrationMode;
  origin: ProviderOrigin;
  /** a szolgáltatóhoz szükséges környezeti változó neve (ha van) */
  envVar?: string | null;
  envConfigured: boolean;
}

export type ModeCheck = { ok: true } | { ok: false; reason: string };

export function checkModeChange(input: ModeChangeInput): ModeCheck {
  if (input.to === "LIVE") return { ok: false, reason: LIVE_LOCKED_MESSAGE };
  if (input.to === "DISABLED") return { ok: true };
  if (input.to === "MOCK") {
    if (input.origin === "external") return { ok: false, reason: "Külső szolgáltatónak nincs mock megvalósítása – használja a saját mock szolgáltatót, vagy sandbox módot." };
    return { ok: true };
  }
  // SANDBOX
  if (input.origin !== "external") return { ok: false, reason: "Sandbox mód csak külső szolgáltatónál értelmezett; a helyi megvalósítás mock módban fut." };
  if (input.envVar && !input.envConfigured) return { ok: false, reason: `Sandbox módhoz a(z) ${input.envVar} környezeti változót kell beállítani (titokkezelőből, nem az adminban).` };
  if (!input.envVar) return { ok: false, reason: "Ehhez a szolgáltatóhoz még nincs adapter – sandbox mód nem kapcsolható." };
  return { ok: true };
}

export function selectableModes(origin: ProviderOrigin): IntegrationMode[] {
  return origin === "external" ? ["DISABLED", "SANDBOX"] : ["DISABLED", "MOCK"];
}
