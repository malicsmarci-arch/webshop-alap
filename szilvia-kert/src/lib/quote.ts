import { z } from "zod";

// A zod 4 alapból kipróbálja, használhat-e `new Function`-t (gyorsított értelmezéshez). Szigorú CSP mellett a böngésző
// ezt a próbát is biztonságiszabály-sértésként jelenti, pedig a hívás el van kapva. A `jitless` mód kihagyja a próbát;
// ekkora űrlapnál a sebességkülönbség nem mérhető.
z.config({ jitless: true });

/**
 * Az ajánlatkérés közös szabályai: ugyanazt a sémát használja az űrlap (kliens) és az API (szerver),
 * így a két oldal nem csúszhat szét.
 */
export const QUOTE_SERVICES = [
  { id: "gyepapolas", label: "Fűnyírás, gyepápolás" },
  { id: "soveny", label: "Sövény, bokrok, metszés" },
  { id: "gyomlalas", label: "Gyomlálás, ágyások" },
  { id: "takaritas", label: "Kerti takarítás, rendbetétel" },
  { id: "ultetes", label: "Ültetés, kisebb kertépítés" },
  { id: "fenntartas", label: "Rendszeres kertfenntartás" },
  { id: "egyeb", label: "Más, leírom" },
] as const;
export type QuoteServiceId = (typeof QUOTE_SERVICES)[number]["id"];

export const FREQUENCIES = [
  { id: "egyszeri", label: "Egyszeri munka" },
  { id: "rendszeres", label: "Rendszeres gondozás" },
  { id: "nem-tudom", label: "Még nem tudom" },
] as const;

export const GARDEN_SIZES = [
  { id: "kicsi", label: "Kicsi", hint: "kb. 200 m²-ig" },
  { id: "kozepes", label: "Közepes", hint: "200–600 m²" },
  { id: "nagy", label: "Nagy", hint: "600 m² felett" },
  { id: "nem-tudom", label: "Nem tudom", hint: "" },
] as const;

export const CONTACT_PREFERENCES = [
  { id: "telefon", label: "Telefonon" },
  { id: "email", label: "E-mailben" },
  { id: "mindegy", label: "Mindegy" },
] as const;

export const PHOTO_RULES = {
  maxCount: 6,
  /** az eredeti fájl legfeljebb ekkora lehet (a böngésző feltöltés előtt kicsinyíti) */
  maxOriginalBytes: 25 * 1024 * 1024,
  /** a szerver ennél nagyobb fájlt nem fogad */
  maxUploadBytes: 8 * 1024 * 1024,
  maxEdge: 2000,
  accept: "image/jpeg,image/png,image/webp,image/heic,image/heif",
} as const;

export const CONSENT_VERSION = "2026-11";

const ids = <T extends readonly { id: string }[]>(list: T) => list.map((x) => x.id) as [T[number]["id"], ...T[number]["id"][]];
const clean = (max: number) => z.string().trim().max(max);

export function normalizePhone(raw: string): string {
  return raw.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
}

export const stepNeedSchema = z.object({
  services: z.array(z.enum(ids(QUOTE_SERVICES))).min(1, "Válasszon legalább egy munkát.").max(QUOTE_SERVICES.length),
  frequency: z.enum(ids(FREQUENCIES), { message: "Válassza ki, egyszeri vagy rendszeres munkáról van-e szó." }),
});

export const stepGardenSchema = z.object({
  settlement: clean(80).min(2, "Adja meg a települést."),
  gardenSize: z.enum(ids(GARDEN_SIZES)).optional(),
  message: clean(2000),
  photoIds: z.array(z.string().min(8).max(40)).max(PHOTO_RULES.maxCount),
});

export const stepContactSchema = z.object({
  name: clean(80).min(2, "Adja meg a nevét."),
  phone: clean(30).refine((v) => {
    const n = normalizePhone(v).replace("+", "");
    return n.length >= 8 && n.length <= 15;
  }, "Adjon meg egy telefonszámot, amelyen visszahívhatom (pl. 06 30 123 4567)."),
  email: z.union([z.literal(""), clean(120).email("Ez az e-mail-cím hibásnak tűnik.")]),
  contactPreference: z.enum(ids(CONTACT_PREFERENCES)),
  consent: z.boolean().refine((v) => v === true, "Az ajánlatkéréshez szükség van a hozzájárulására."),
});

export const quoteSchema = stepNeedSchema
  .merge(stepGardenSchema)
  .merge(stepContactSchema)
  .extend({
    draftToken: z.string().regex(/^[A-Za-z0-9-]{16,64}$/),
    sourcePath: clean(200).optional(),
    /** mézesbödön: ember nem tölti ki. Szándékosan semmitmondó név, hogy a böngésző automatikus kitöltése ne találjon rá. */
    hp: z.string().max(200).optional(),
    /** az űrlap megnyitása óta eltelt idő (ms) */
    elapsedMs: z.number().int().nonnegative().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.contactPreference === "email" && !v.email) ctx.addIssue({ code: "custom", path: ["email"], message: "E-mailes válaszhoz adja meg az e-mail-címét." });
    if (v.services.includes("egyeb") && v.message.length < 5) ctx.addIssue({ code: "custom", path: ["message"], message: "Írja le pár szóban, miben segíthetek." });
  });

export type QuoteInput = z.infer<typeof quoteSchema>;

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

const label = (list: readonly { id: string; label: string }[], id: string | null | undefined) => list.find((x) => x.id === id)?.label ?? id ?? "–";
export const serviceLabel = (id: string) => label(QUOTE_SERVICES, id);
export const frequencyLabel = (id: string) => label(FREQUENCIES, id);
export const gardenSizeLabel = (id: string | null | undefined) => {
  const s = GARDEN_SIZES.find((x) => x.id === id);
  return s ? (s.hint ? `${s.label} (${s.hint})` : s.label) : "–";
};
export const contactPreferenceLabel = (id: string) => label(CONTACT_PREFERENCES, id);
