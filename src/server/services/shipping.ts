import "server-only";
import { quoteShipping, type MethodDef, type ShippingItem, type ZoneDef } from "@/domain/shipping/shipping";
import { db } from "../db";

export async function loadShippingConfig(): Promise<{ methods: MethodDef[]; zones: ZoneDef[] }> {
  const [methods, zones] = await Promise.all([
    db.shippingMethod.findMany({ include: { zones: true }, orderBy: { sortOrder: "asc" } }),
    db.shippingZone.findMany(),
  ]);
  return {
    zones: zones.map((z) => ({ id: z.id, code: z.code, name: z.name, postalPrefixes: z.postalPrefixes })),
    methods: methods.map((m) => ({
      code: m.code,
      name: m.name,
      kind: m.kind,
      description: m.description,
      maxLengthMm: m.maxLengthMm,
      maxWeightGrams: m.maxWeightGrams,
      allowsFragile: m.allowsFragile,
      isActive: m.isActive,
      sortOrder: m.sortOrder,
      leadTimeText: m.leadTimeText,
      rates: m.zones.map((r) => ({ zoneId: r.zoneId, minWeightGrams: r.minWeightGrams, maxWeightGrams: r.maxWeightGrams, priceNet: r.priceNet, freeAboveNet: r.freeAboveNet, isDemo: r.isDemo })),
    })),
  };
}

export async function shippingOptions(items: ShippingItem[], postalCode: string | null, orderNet: number) {
  const cfg = await loadShippingConfig();
  return quoteShipping({ items, postalCode, orderNet, ...cfg });
}
