import { MockPaymentProvider } from "./mock";
import { BarionPaymentProvider } from "./barion";
import { assertMockAllowed, resolveAppUrl } from "@/config/runtime";
import { requireProviderSecret, resolveEndpoint } from "../provider-endpoints";
import type { PaymentProvider } from "./types";

let instance: PaymentProvider | null = null;
let instanceKey: string | null = null;

/**
 * A beállított fizetési szolgáltató. `mock`: fejlesztés és staging. `barion`: csak a
 * provider-endpoints.ts szabályai szerint (fejlesztésben hamis szerver / Barion teszt; élesben
 * csak a LIVE_PROVIDERS-be felvett és jóváhagyott szolgáltató – jelenleg egyik sem).
 */
export function getPaymentProvider(): PaymentProvider {
  const key = process.env.PAYMENT_PROVIDER || "mock";
  if (instance && instanceKey === key) return instance;
  if (key === "mock") {
    assertMockAllowed("fizetés");
    instance = new MockPaymentProvider();
  } else if (key === "barion") {
    const ep = resolveEndpoint("barion");
    const appUrl = resolveAppUrl();
    if (!appUrl) throw new Error("barion: APP_URL hiányzik (a visszahívási címhez).");
    instance = new BarionPaymentProvider({ ...ep, posKey: requireProviderSecret("barion", "BARION_POS_KEY"), payee: requireProviderSecret("barion", "BARION_PAYEE"), appUrl });
  } else {
    throw new Error(`A(z) "${key}" fizetési szolgáltató nincs integrálva (mock | barion).`);
  }
  instanceKey = key;
  return instance;
}

/** Teszteknek: a gyorsítótárazott példány eldobása (környezetváltozó-váltás után). */
export function resetPaymentProvider() {
  instance = null;
  instanceKey = null;
}
export type { PaymentProvider } from "./types";
