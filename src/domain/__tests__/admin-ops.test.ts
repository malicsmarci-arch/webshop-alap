import { describe, expect, it } from "vitest";
import { funnel, grossMargin, isLowStock, orderNetRevenue, periodStart, SHOP_FUNNEL } from "../reporting/metrics";
import { attributesToRows, normalizeAttributes, slugify } from "../catalog/admin-rules";

describe("vezetői mutatók", () => {
  it("tölcsér arányok", () => {
    const f = funnel(SHOP_FUNNEL, { product_view: 200, add_to_cart: 50, begin_checkout: 20, purchase: 5 });
    expect(f[0].fromStartPct).toBe(100);
    expect(f[1].fromPrevPct).toBe(25);
    expect(f[3].fromStartPct).toBe(2.5);
    expect(funnel(SHOP_FUNNEL, {})[1].fromPrevPct).toBeNull();
  });

  it("fedezet: bekerülési ár nélkül n/a, részlegesnél jelöl", () => {
    expect(grossMargin({ revenueWithCostNet: 0, costNet: 0, revenueWithoutCostNet: 1000, linesWithCost: 0, linesWithoutCost: 2 }).marginNet).toBeNull();
    const m = grossMargin({ revenueWithCostNet: 10_000, costNet: 6_200, revenueWithoutCostNet: 10_000, linesWithCost: 1, linesWithoutCost: 1 });
    expect(m.marginNet).toBe(3_800);
    expect(m.marginPct).toBe(38);
    expect(m.coveragePct).toBe(50);
    expect(m.partial).toBe(true);
  });

  it("nettó árbevétel, alacsony készlet, időszak", () => {
    expect(orderNetRevenue({ itemsNet: 1000, discountNet: 100, shippingNet: null })).toBe(900);
    expect(isLowStock({ onHand: 12, reserved: 2, reorderPoint: 10 })).toBe(true);
    expect(isLowStock({ onHand: 12, reserved: 0, reorderPoint: null })).toBe(false);
    const now = new Date("2026-03-31T00:00:00Z");
    expect(periodStart("30", now).since?.toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(periodStart("osszes", now).since).toBeNull();
    expect(periodStart("x", now).key).toBe("90");
  });
});

describe("termékadmin szabályok", () => {
  it("jellemzők normalizálása", () => {
    expect(normalizeAttributes([{ key: " Űrtartalom ", value: "3" }, { key: "Anyag", value: "kerámia" }, { key: "", value: "" }])).toEqual({ Űrtartalom: 3, Anyag: "kerámia" });
    expect(() => normalizeAttributes([{ key: "a", value: "1" }, { key: "a", value: "2" }])).toThrow(/Ismétlődő/);
    expect(() => normalizeAttributes([{ key: "", value: "x" }])).toThrow(/nevet/);
    expect(attributesToRows({ a: 1, b: true })).toEqual([{ key: "a", value: "1" }, { key: "b", value: "true" }]);
    expect(slugify("Illatgyertya – Vanília 150 g")).toBe("illatgyertya-vanilia-150-g");
  });
});
