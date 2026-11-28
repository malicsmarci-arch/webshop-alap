import "server-only";
import { z } from "zod";
import { boundedArray } from "@/lib/zod-bounded";
import { SETTING_DEFAULTS } from "../../settings";
import { requiredInt } from "./util";
import { audit } from "../../audit";
import { db } from "../../db";
import { NotFoundError, UserError } from "../../errors";

const bool = z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean());
const optInt = (min = 0) => z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number({ invalid_type_error: "Egész számot adjon meg." }).int("Egész szám.").min(min, `Legalább ${min}.`).nullable());
const optText = (max: number) => z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(max).nullable().optional());
const int = (min = 0) => requiredInt(min);

// ---------------------------------------------------------------- Szállítás

export async function shippingConfig() {
  const [methods, zones] = await Promise.all([
    db.shippingMethod.findMany({ orderBy: { sortOrder: "asc" }, include: { zones: { include: { zone: { select: { code: true, name: true } } }, orderBy: [{ zoneId: "asc" }, { minWeightGrams: "asc" }] }, _count: { select: { shipments: true } } } }),
    db.shippingZone.findMany({ orderBy: { code: "asc" }, include: { _count: { select: { rates: true } } } }),
  ]);
  return { methods, zones };
}

export const shippingMethodSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: optText(400),
  carrier: optText(80),
  maxLengthMm: optInt(1),
  maxWeightGrams: optInt(1),
  maxPackageGirthMm: optInt(1),
  allowsFragile: bool,
  isActive: bool,
  sortOrder: int(0),
  leadTimeText: optText(80),
});

export async function updateShippingMethod(id: string, raw: unknown, actorId: string) {
  const d = shippingMethodSchema.parse(raw);
  const before = await db.shippingMethod.findUnique({ where: { id } });
  if (!before) throw new NotFoundError();
  const data = { ...d, description: d.description ?? null, carrier: d.carrier ?? null, leadTimeText: d.leadTimeText ?? null };
  await db.shippingMethod.update({ where: { id }, data });
  await audit({ actorId, action: "shipping_method.update", entityType: "ShippingMethod", entityId: id, before, after: data });
}

export const shippingZoneSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(20).regex(/^[A-Z0-9_]+$/, "Csak nagybetű, szám, aláhúzás."),
  name: z.string().trim().min(2).max(80),
  postalPrefixes: z.preprocess(
    (v) => (typeof v === "string" ? v.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean) : v),
    boundedArray(z.string().regex(/^[1-9]\d{0,3}$/, "Irányítószám-előtag: 1–4 számjegy (pl. 89 vagy 8360)."), 200).pipe(z.array(z.string()).min(1, "Adjon meg legalább egy előtagot.")),
  ),
});

export async function saveShippingZone(raw: unknown, actorId: string, id?: string) {
  const d = shippingZoneSchema.parse(raw);
  const before = id ? await db.shippingZone.findUnique({ where: { id } }) : null;
  if (id && !before) throw new NotFoundError();
  const clash = await db.shippingZone.findUnique({ where: { code: d.code } });
  if (clash && clash.id !== id) throw new UserError("Ilyen kódú zóna már létezik.");
  const z2 = id ? await db.shippingZone.update({ where: { id }, data: d }) : await db.shippingZone.create({ data: d });
  await audit({ actorId, action: id ? "shipping_zone.update" : "shipping_zone.create", entityType: "ShippingZone", entityId: z2.id, before, after: d });
  return z2;
}

export async function deleteShippingZone(id: string, actorId: string) {
  const z2 = await db.shippingZone.findUnique({ where: { id }, include: { _count: { select: { rates: true } } } });
  if (!z2) throw new NotFoundError();
  if (z2._count.rates > 0) throw new UserError("A zónához tarifa tartozik – előbb törölje a tarifákat.");
  await db.shippingZone.delete({ where: { id } });
  await audit({ actorId, action: "shipping_zone.delete", entityType: "ShippingZone", entityId: id, before: z2 });
}

export const shippingRateSchema = z
  .object({
    methodId: z.string().min(1),
    zoneId: z.preprocess((v) => (v === "" || v === undefined ? null : v), z.string().nullable()),
    minWeightGrams: int(0),
    maxWeightGrams: optInt(1),
    priceNet: int(0),
    freeAboveNet: optInt(1),
    isDemo: bool,
    note: optText(200),
    confirmReal: bool,
  })
  .refine((r) => r.maxWeightGrams === null || r.maxWeightGrams > r.minWeightGrams, { path: ["maxWeightGrams"], message: "A felső határ legyen nagyobb az alsónál." });

/** Tarifa: DEMÓ jelölés levétele csak „valós, jóváhagyott tarifa” megerősítéssel. */
export async function saveShippingRate(raw: unknown, actorId: string, id?: string) {
  const d = shippingRateSchema.parse(raw);
  const before = id ? await db.shippingRate.findUnique({ where: { id } }) : null;
  if (id && !before) throw new NotFoundError();
  if (!(await db.shippingMethod.findUnique({ where: { id: d.methodId } }))) throw new UserError("Ismeretlen szállítási mód.");
  if (d.zoneId && !(await db.shippingZone.findUnique({ where: { id: d.zoneId } }))) throw new UserError("Ismeretlen zóna.");
  const becomesReal = !d.isDemo && (before ? before.isDemo : true);
  if (becomesReal && !d.confirmReal) throw new UserError("A DEMÓ jelölés levételéhez erősítse meg: „valós, jóváhagyott tarifa”.");
  const { confirmReal: _c, ...data } = { ...d, note: d.note ?? null };
  const r = id ? await db.shippingRate.update({ where: { id }, data }) : await db.shippingRate.create({ data });
  await audit({ actorId, action: id ? "shipping_rate.update" : "shipping_rate.create", entityType: "ShippingRate", entityId: r.id, before, after: data });
  return r;
}

export async function deleteShippingRate(id: string, actorId: string) {
  const r = await db.shippingRate.findUnique({ where: { id } });
  if (!r) throw new NotFoundError();
  await db.shippingRate.delete({ where: { id } });
  await audit({ actorId, action: "shipping_rate.delete", entityType: "ShippingRate", entityId: id, before: r });
}

// ---------------------------------------------------------------- Általános beállítások

/** Bizonylatszám-számlálók (seq:*) itt nem szerkeszthetők. */
export async function listSettings() {
  const rows = await db.setting.findMany({ where: { NOT: { key: { startsWith: "seq:" } } }, orderBy: { key: "asc" } });
  const known = Object.entries(SETTING_DEFAULTS).filter(([k]) => !rows.some((r) => r.key === k)).map(([key, d]) => ({ key, value: d.value as unknown, description: d.description as string | null, isPlaceholder: d.isPlaceholder as boolean, updatedAt: null as Date | null, missing: true }));
  return [...rows.map((r) => ({ ...r, missing: false })), ...known];
}

export function parseSettingValue(raw: string, previous: unknown): unknown {
  const t = raw.trim();
  if (typeof previous === "number") {
    const n = Number(t.replace(",", "."));
    if (!Number.isFinite(n)) throw new UserError("Számot adjon meg.");
    return n;
  }
  if (typeof previous === "boolean") return t === "true" || t === "on" || t === "1";
  if (typeof previous === "string" || previous === undefined || previous === null) {
    if (t.length === 0) throw new UserError("Az érték nem lehet üres.");
    if (t.length > 500) throw new UserError("Legfeljebb 500 karakter.");
    return t;
  }
  try {
    return JSON.parse(t);
  } catch {
    throw new UserError("Érvénytelen JSON érték.");
  }
}

export async function saveSetting(key: string, rawValue: string, isPlaceholder: boolean, actorId: string) {
  if (key.startsWith("seq:")) throw new UserError("A bizonylatszám-számláló nem szerkeszthető.");
  const before = await db.setting.findUnique({ where: { key } });
  const def = (SETTING_DEFAULTS as Record<string, { value: unknown; description: string }>)[key];
  if (!before && !def) throw new NotFoundError("Ismeretlen beállítás.");
  const value = parseSettingValue(rawValue, before?.value ?? def?.value);
  await db.setting.upsert({ where: { key }, create: { key, value: value as never, description: def?.description, isPlaceholder }, update: { value: value as never, isPlaceholder } });
  await audit({ actorId, action: "setting.update", entityType: "Setting", entityId: key, before: before ? { value: before.value, isPlaceholder: before.isPlaceholder } : null, after: { value, isPlaceholder } });
}
