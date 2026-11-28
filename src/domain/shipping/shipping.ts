/**
 * Szállítási motor.
 *
 * A motor módonként ellenőrzi a hossz-, tömeg- és törékenységi korlátokat
 * (pl. csomagautomatába csak kisebb, könnyebb küldemény fér).
 *
 * ALAPELV: díjat SOHA nem talál ki. Ha egy módhoz/zónához/súlysávhoz nincs
 * rögzített tarifa, a mód "egyedi ajánlat" státuszba kerül (requiresQuote).
 */

export type ShippingKind = "PICKUP" | "OWN_DELIVERY" | "PARCEL" | "PARCEL_LOCKER" | "CUSTOM_QUOTE";

export interface ShippingItem {
  variantId: string;
  quantity: number;
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  weightGrams: number; // darabonként
  fragile: boolean;
}

export interface ZoneDef {
  id: string;
  code: string;
  name: string;
  postalPrefixes: string[];
}

export interface RateDef {
  zoneId: string | null; // null = országos
  minWeightGrams: number;
  maxWeightGrams: number | null;
  priceNet: number;
  freeAboveNet: number | null;
  isDemo: boolean;
}

export interface MethodDef {
  code: string;
  name: string;
  kind: ShippingKind;
  description?: string | null;
  maxLengthMm: number | null;
  maxWeightGrams: number | null;
  allowsFragile: boolean;
  isActive: boolean;
  sortOrder: number;
  leadTimeText?: string | null;
  rates: RateDef[];
}

export interface ShippingQuoteRequest {
  items: ShippingItem[];
  postalCode: string | null;
  orderNet: number;
  methods: MethodDef[];
  zones: ZoneDef[];
}

export interface ShippingOption {
  code: string;
  name: string;
  kind: ShippingKind;
  description?: string | null;
  leadTimeText?: string | null;
  available: boolean;
  reason?: string;
  priceNet: number | null;
  requiresQuote: boolean;
  isDemoRate: boolean;
  zone?: string;
}

export interface ShipmentProfile {
  maxLengthMm: number;
  totalWeightGrams: number;
  totalPieces: number;
  fragile: boolean;
  isOversize: boolean;
}

/** 2000 mm felett jellemzően nem standard csomag – raklap vagy saját szállítás */
export const OVERSIZE_LENGTH_MM = 2000;

export function profile(items: ShippingItem[]): ShipmentProfile {
  const maxLengthMm = items.reduce((m, i) => Math.max(m, i.lengthMm), 0);
  return {
    maxLengthMm,
    totalWeightGrams: items.reduce((s, i) => s + i.weightGrams * i.quantity, 0),
    totalPieces: items.reduce((s, i) => s + i.quantity, 0),
    fragile: items.some((i) => i.fragile),
    isOversize: maxLengthMm > OVERSIZE_LENGTH_MM,
  };
}

export function isValidHuPostalCode(pc: string | null | undefined): boolean {
  return !!pc && /^[1-9]\d{3}$/.test(pc.trim());
}

export function matchZone(postalCode: string | null, zones: ZoneDef[]): ZoneDef | null {
  if (!postalCode) return null;
  const pc = postalCode.trim();
  let best: { z: ZoneDef; len: number } | null = null;
  for (const z of zones)
    for (const p of z.postalPrefixes)
      if (pc.startsWith(p) && (!best || p.length > best.len)) best = { z, len: p.length };
  return best?.z ?? null;
}

export function quoteShipping(req: ShippingQuoteRequest): ShippingOption[] {
  const prof = profile(req.items);
  const zone = matchZone(req.postalCode, req.zones);
  const validPc = isValidHuPostalCode(req.postalCode);

  const options = req.methods
    .filter((m) => m.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map<ShippingOption>((m) => {
      const base = { code: m.code, name: m.name, kind: m.kind, description: m.description, leadTimeText: m.leadTimeText, zone: zone?.name };
      if (m.kind === "CUSTOM_QUOTE")
        return { ...base, available: true, priceNet: null, requiresQuote: true, isDemoRate: false };

      if (m.maxLengthMm && prof.maxLengthMm > m.maxLengthMm)
        return { ...base, available: false, reason: `A leghosszabb tétel (${prof.maxLengthMm} mm) meghaladja a ${m.maxLengthMm} mm-es hosszlimitet.`, priceNet: null, requiresQuote: false, isDemoRate: false };
      if (m.maxWeightGrams && prof.totalWeightGrams > m.maxWeightGrams)
        return { ...base, available: false, reason: `A küldemény tömege (${(prof.totalWeightGrams / 1000).toFixed(1)} kg) meghaladja a limitet.`, priceNet: null, requiresQuote: false, isDemoRate: false };
      if (prof.fragile && !m.allowsFragile)
        return { ...base, available: false, reason: "Törékeny termék ezzel a móddal nem szállítható.", priceNet: null, requiresQuote: false, isDemoRate: false };

      if (m.kind !== "PICKUP" && !validPc)
        return { ...base, available: false, reason: "Adjon meg érvényes magyar irányítószámot.", priceNet: null, requiresQuote: false, isDemoRate: false };

      // zóna szerinti, majd országos tarifa
      const inBand = (r: RateDef) =>
        prof.totalWeightGrams >= r.minWeightGrams && (r.maxWeightGrams === null || prof.totalWeightGrams <= r.maxWeightGrams);
      const zoneRates = m.rates.filter((r) => r.zoneId !== null);
      // zónához kötött saját kiszállítás: csak ott elérhető, ahol a módhoz az illeszkedő zónára tarifa van
      // (egy általános/országos zóna illeszkedése nem teszi elérhetővé)
      if (m.kind === "OWN_DELIVERY" && zoneRates.length > 0 && !(zone && zoneRates.some((r) => r.zoneId === zone.id)))
        return { ...base, available: false, reason: "Saját kiszállítás ezen a területen nem elérhető.", priceNet: null, requiresQuote: false, isDemoRate: false };
      const rate =
        (zone && m.rates.find((r) => r.zoneId === zone.id && inBand(r))) || m.rates.find((r) => r.zoneId === null && inBand(r));
      if (!rate) {
        // nincs rögzített tarifa -> egyedi ajánlat, nem találunk ki díjat
        return { ...base, available: true, priceNet: null, requiresQuote: true, isDemoRate: false, reason: "Ehhez a küldeményhez nincs rögzített tarifa – egyedi fuvardíjat adunk." };
      }
      const price = rate.freeAboveNet !== null && req.orderNet >= rate.freeAboveNet ? 0 : rate.priceNet;
      return { ...base, available: true, priceNet: price, requiresQuote: false, isDemoRate: rate.isDemo };
    });
  return options;
}
