import "server-only";
import type { IntegrationMode } from "@prisma/client";
import { checkModeChange, selectableModes, type ProviderOrigin } from "@/domain/integrations/modes";
import { audit } from "../../audit";
import { db } from "../../db";
import { NotFoundError, UserError } from "../../errors";

export interface ProviderMeta {
  name: string;
  origin: ProviderOrigin;
  /** a szolgáltató ÁLLÍTOTT állapota a kódban (ready = van működő megvalósítás) */
  status: "ready" | "not_configured" | "disabled";
  docsUrl?: string;
  notes: string;
  /** a szükséges titok környezeti változójának neve – az értékét SOHA nem jelenítjük meg */
  envVar?: string;
}

/** Szolgáltatók leírása. A Barion, Számlázz.hu és Brevo adapter kész, de csak jóváhagyás után kapcsolható be élesben. */
const OTHER_PROVIDERS: Record<string, Record<string, ProviderMeta>> = {
  payment: {
    mock: { name: "Mock fizetés (TESZT)", origin: "mock", status: "ready", notes: "Szimulált kártyás fizetés aláírt webhookkal. Valódi terhelés nem történik." },
    barion: { name: "Barion", origin: "external", status: "not_configured", envVar: "BARION_POS_KEY", notes: "Adapter kész (hamis szerverrel tesztelve). Élesítéshez szerződés, sandbox-próba és LIVE_PROVIDERS-jóváhagyás kell – docs/INTEGRATIONS.md." },
  },
  invoicing: {
    mock: { name: "Mock számlázó (TESZT- sorszám)", origin: "mock", status: "ready", notes: "Valódi számla és NAV-adatszolgáltatás nem keletkezik." },
    szamlazzhu: { name: "Számlázz.hu", origin: "external", status: "not_configured", envVar: "SZAMLAZZ_AGENT_KEY", notes: "Adapter kész (Számla Agent, hamis szerverrel tesztelve). NAV-adatszolgáltatás csak éles fiókkal – docs/INTEGRATIONS.md." },
  },
  email: {
    "dev-outbox": { name: "Demó postafiók (dev-outbox)", origin: "mock", status: "ready", notes: "Minden levél az adatbázisba kerül (Admin › Demó postafiók), semmi nem megy ki." },
    brevo: { name: "Brevo", origin: "external", status: "not_configured", envVar: "BREVO_API_KEY", notes: "Adapter kész (hamis szerverrel tesztelve). Élesítéshez hitelesített feladó-domain (SPF/DKIM) kell." },
  },
  shipping: {
    mock: { name: "Mock fuvarozó (TESZT követőszám)", origin: "mock", status: "ready", notes: "Címke és követés szimulálva, külső fuvarozói rendszert nem hív." },
  },
  analytics: {
    "local-events": { name: "Saját eseménynapló (első feles)", origin: "local", status: "ready", notes: "Anonim események az AnalyticsEvent táblába (TESZT jelöléssel)." },
    ga4: { name: "Google Analytics 4", origin: "external", status: "not_configured", envVar: "NEXT_PUBLIC_GA4_ID", notes: "Csak hozzájárulás-kezeléssel (Consent Mode) és Measurement ID-val kapcsolható." },
  },
};

export const CATEGORY_LABEL: Record<string, string> = {
  payment: "Fizetés",
  invoicing: "Számlázás",
  shipping: "Szállítás / fuvarozó",
  email: "E-mail",
  analytics: "Analitika",
};

export function providerMeta(category: string, provider: string): ProviderMeta {
  return OTHER_PROVIDERS[category]?.[provider] ?? { name: provider, origin: "external", status: "not_configured", notes: "Ismeretlen szolgáltató – nincs megvalósítás." };
}

const envSet = (name?: string) => !!name && typeof process.env[name] === "string" && process.env[name]!.trim().length > 0;

/** Integrációk kategóriánként. Titkot NEM ad vissza – csak azt, hogy a környezeti változó be van-e állítva. */
export async function listIntegrations() {
  const rows = await db.integrationConfig.findMany({ orderBy: [{ category: "asc" }, { priority: "asc" }, { provider: "asc" }] });
  const items = rows.map((r) => {
    const meta = providerMeta(r.category, r.provider);
    const settings = r.settings && typeof r.settings === "object" && !Array.isArray(r.settings) ? (r.settings as Record<string, unknown>) : {};
    return {
      id: r.id, category: r.category, provider: r.provider, mode: r.mode, isPrimary: r.isPrimary, priority: r.priority,
      lastCheckAt: r.lastCheckAt, lastStatus: r.lastStatus, updatedAt: r.updatedAt,
      note: typeof settings.note === "string" ? settings.note : null,
      meta, envVar: meta.envVar ?? null, envConfigured: envSet(meta.envVar), selectableModes: selectableModes(meta.origin),
    };
  });
  const order = Object.keys(CATEGORY_LABEL);
  const groups = [...new Set(items.map((i) => i.category))]
    .sort((a, b) => (order.indexOf(a) + 100 * +(order.indexOf(a) < 0)) - (order.indexOf(b) + 100 * +(order.indexOf(b) < 0)))
    .map((category) => ({ category, label: CATEGORY_LABEL[category] ?? category, items: items.filter((i) => i.category === category) }));
  return groups;
}

const MODES: IntegrationMode[] = ["DISABLED", "MOCK", "SANDBOX", "LIVE"];

/** Üzemmód-váltás – a LIVE szerveroldalon MINDIG elutasítva. */
export async function setIntegrationMode(id: string, to: string, actorId: string) {
  if (!MODES.includes(to as IntegrationMode)) throw new UserError("Érvénytelen üzemmód.");
  const r = await db.integrationConfig.findUnique({ where: { id } });
  if (!r) throw new NotFoundError();
  const meta = providerMeta(r.category, r.provider);
  const check = checkModeChange({ to: to as IntegrationMode, origin: meta.origin, envVar: meta.envVar, envConfigured: envSet(meta.envVar) });
  if (!check.ok) {
    await audit({ actorId, action: "integration.mode_refused", entityType: "IntegrationConfig", entityId: id, before: { mode: r.mode }, after: { requested: to, reason: check.reason } });
    throw new UserError(check.reason);
  }
  if (r.isPrimary && to === "DISABLED" && r.category !== "analytics") throw new UserError("Az elsődleges szolgáltató nem kapcsolható ki – előbb jelöljön ki másik elsődlegest.");
  await db.integrationConfig.update({ where: { id }, data: { mode: to as IntegrationMode } });
  await audit({ actorId, action: "integration.mode", entityType: "IntegrationConfig", entityId: id, before: { mode: r.mode }, after: { mode: to } });
}

export async function setIntegrationPrimary(id: string, actorId: string) {
  const r = await db.integrationConfig.findUnique({ where: { id } });
  if (!r) throw new NotFoundError();
  if (r.mode === "DISABLED") throw new UserError("Kikapcsolt szolgáltató nem lehet elsődleges.");
  await db.$transaction(async (tx) => {
    await tx.integrationConfig.updateMany({ where: { category: r.category }, data: { isPrimary: false } });
    await tx.integrationConfig.update({ where: { id }, data: { isPrimary: true } });
    await audit({ actorId, action: "integration.primary", entityType: "IntegrationConfig", entityId: id, after: { category: r.category, provider: r.provider } }, tx);
  });
}
