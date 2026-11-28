import { describe, expect, it } from "vitest";
import { matchZone, quoteShipping, type MethodDef, type ShippingItem, type ZoneDef } from "../shipping/shipping";

const zones: ZoneDef[] = [
  { id: "z-zala", code: "ZALA", name: "Zala", postalPrefixes: ["87", "88", "89", "83"] },
  { id: "z-zeg", code: "ZEG", name: "Zalaegerszeg", postalPrefixes: ["8900"] },
];
const panel: ShippingItem = { variantId: "v", quantity: 6, lengthMm: 2780, widthMm: 600, thicknessMm: 9, weightGrams: 9_000, fragile: true };
const small: ShippingItem = { variantId: "a", quantity: 2, lengthMm: 300, widthMm: 200, thicknessMm: 80, weightGrams: 1_200, fragile: false };

const methods: MethodDef[] = [
  { code: "pickup", name: "Átvétel", kind: "PICKUP", maxLengthMm: null, maxWeightGrams: null, allowsFragile: true, isActive: true, sortOrder: 0, rates: [{ zoneId: null, minWeightGrams: 0, maxWeightGrams: null, priceNet: 0, freeAboveNet: null, isDemo: false }] },
  { code: "own", name: "Saját", kind: "OWN_DELIVERY", maxLengthMm: 3100, maxWeightGrams: 800_000, allowsFragile: true, isActive: true, sortOrder: 1, rates: [{ zoneId: "z-zala", minWeightGrams: 0, maxWeightGrams: null, priceNet: 12_000, freeAboveNet: 300_000, isDemo: true }] },
  { code: "parcel", name: "Csomag", kind: "PARCEL", maxLengthMm: 2000, maxWeightGrams: 40_000, allowsFragile: false, isActive: true, sortOrder: 2, rates: [] },
  { code: "pallet", name: "Raklap", kind: "PARCEL_LOCKER", maxLengthMm: 3000, maxWeightGrams: 1_000_000, allowsFragile: true, isActive: true, sortOrder: 3, rates: [] },
  { code: "quote", name: "Egyedi", kind: "CUSTOM_QUOTE", maxLengthMm: null, maxWeightGrams: null, allowsFragile: true, isActive: true, sortOrder: 9, rates: [] },
  { code: "off", name: "Kikapcsolt", kind: "PARCEL", maxLengthMm: null, maxWeightGrams: null, allowsFragile: true, isActive: false, sortOrder: 5, rates: [] },
];

describe("zóna-illesztés", () => {
  it("a leghosszabb előtag nyer", () => {
    expect(matchZone("8900", zones)?.code).toBe("ZEG");
    expect(matchZone("8360", zones)?.code).toBe("ZALA");
    expect(matchZone("1051", zones)).toBeNull();
  });
});

describe("szállítási ajánlat", () => {
  it("2780 mm-es panel: csomagküldő nem elérhető hossz miatt", () => {
    const opts = quoteShipping({ items: [panel], postalCode: "8360", orderNet: 100_000, methods, zones });
    const parcel = opts.find((o) => o.code === "parcel")!;
    expect(parcel.available).toBe(false);
    expect(parcel.reason).toMatch(/hosszlimit/);
    expect(opts.find((o) => o.code === "off")).toBeUndefined();
  });
  it("saját kiszállítás Zalában DEMÓ tarifával; ingyenes küszöb felett 0", () => {
    const o1 = quoteShipping({ items: [panel], postalCode: "8360", orderNet: 100_000, methods, zones }).find((o) => o.code === "own")!;
    expect(o1).toMatchObject({ available: true, priceNet: 12_000, isDemoRate: true });
    const o2 = quoteShipping({ items: [panel], postalCode: "8360", orderNet: 350_000, methods, zones }).find((o) => o.code === "own")!;
    expect(o2.priceNet).toBe(0);
  });
  it("saját kiszállítás akkor sem elérhető Budapestre, ha országos zóna is létezik", () => {
    const withNational = [...zones, { id: "z-hu", code: "HU", name: "Országos", postalPrefixes: ["1", "8", "9"] }];
    const bp = quoteShipping({ items: [panel], postalCode: "1051", orderNet: 100_000, methods, zones: withNational }).find((o) => o.code === "own")!;
    expect(bp.available).toBe(false);
    // Zalában a pontosabb zóna nyer, ott elérhető marad
    const zala = quoteShipping({ items: [panel], postalCode: "8360", orderNet: 100_000, methods, zones: withNational }).find((o) => o.code === "own")!;
    expect(zala).toMatchObject({ available: true, priceNet: 12_000 });
  });
  it("saját kiszállítás zónán kívül nem elérhető (Budapest)", () => {
    const o = quoteShipping({ items: [panel], postalCode: "1051", orderNet: 100_000, methods, zones }).find((o) => o.code === "own")!;
    expect(o.available).toBe(false);
  });
  it("tarifa nélküli raklapos mód: egyedi ajánlat, nem kitalált díj", () => {
    const o = quoteShipping({ items: [panel], postalCode: "1051", orderNet: 100_000, methods, zones }).find((o) => o.code === "pallet")!;
    expect(o).toMatchObject({ available: true, priceNet: null, requiresQuote: true });
  });
  it("kis, nem törékeny kiegészítő mehet csomagban (tarifa nélkül -> ajánlat)", () => {
    const o = quoteShipping({ items: [small], postalCode: "1051", orderNet: 10_000, methods, zones }).find((o) => o.code === "parcel")!;
    expect(o.available).toBe(true);
    expect(o.requiresQuote).toBe(true);
  });
  it("érvénytelen irányítószám", () => {
    const o = quoteShipping({ items: [small], postalCode: "abc", orderNet: 10_000, methods, zones });
    expect(o.find((x) => x.code === "own")!.available).toBe(false);
    expect(o.find((x) => x.code === "pickup")!.available).toBe(true);
  });
  it("tömeglimit", () => {
    const heavy = { ...panel, quantity: 100 };
    const o = quoteShipping({ items: [heavy], postalCode: "8360", orderNet: 1, methods, zones }).find((x) => x.code === "own")!;
    expect(o.available).toBe(false);
  });
});
