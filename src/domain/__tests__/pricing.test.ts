import { describe, expect, it } from "vitest";
import { allocateDiscount, calculateTotals, checkCoupon, resolveUnitPrice, type CouponInput, type PriceLineInput } from "../pricing/pricing";

const line = (o: Partial<PriceLineInput> = {}): PriceLineInput => ({
  variantId: "v1", categoryId: "c-slim", quantity: 1, listPriceNet: 10_000, vatRate: 27, ...o,
});
const coupon = (o: Partial<CouponInput> = {}): CouponInput => ({
  code: "TESZT10", type: "PERCENT", value: 10, usedCount: 0, categoryIds: [], b2cOnly: false, isActive: true, ...o,
});
const B2C = { customerType: "B2C" as const };

describe("egységár feloldás", () => {
  it("lakossági vevő listaárat kap", () => {
    expect(resolveUnitPrice(line(), B2C)).toMatchObject({ unitPriceNet: 10_000, rule: "list" });
  });
  it("partneri tételes ár elsőbbséget élvez a kategória-kedvezménnyel szemben", () => {
    const r = resolveUnitPrice(line(), { customerType: "B2B", priceList: { defaultDiscountPct: 5, categoryDiscounts: { "c-slim": 15 }, entries: { v1: 8_000 } } });
    expect(r).toMatchObject({ unitPriceNet: 8_000, rule: "pricelist_entry", discountPct: 20 });
  });
  it("kategória-kedvezmény az alap-kedvezmény helyett", () => {
    const r = resolveUnitPrice(line(), { customerType: "B2B", priceList: { defaultDiscountPct: 5, categoryDiscounts: { "c-slim": 15 }, entries: {} } });
    expect(r.unitPriceNet).toBe(8_500);
  });
  it("B2C vevő nem kap partneri árat akkor sem, ha árlista van a kontextusban", () => {
    const r = resolveUnitPrice(line(), { customerType: "B2C", priceList: { defaultDiscountPct: 30, entries: {} } });
    expect(r.unitPriceNet).toBe(10_000);
  });
  it("mennyiségi lépcső: a legkedvezőbb érvényes, nem halmozódik", () => {
    const tiers = [{ minQty: 10, discountPct: 5, audience: "ALL" as const }, { minQty: 20, discountPct: 8, audience: "ALL" as const }, { minQty: 5, discountPct: 12, audience: "B2B" as const }];
    expect(resolveUnitPrice(line({ quantity: 25, volumeTiers: tiers }), B2C).unitPriceNet).toBe(9_200);
    expect(resolveUnitPrice(line({ quantity: 9, volumeTiers: tiers }), B2C).unitPriceNet).toBe(10_000);
    const b2b = resolveUnitPrice(line({ quantity: 25, volumeTiers: tiers }), { customerType: "B2B", priceList: { defaultDiscountPct: 10, entries: {} } });
    expect(b2b).toMatchObject({ unitPriceNet: 8_800, rule: "volume" });
  });
  it("hibás mennyiség hibát dob", () => {
    expect(() => resolveUnitPrice(line({ quantity: 0 }), B2C)).toThrow();
    expect(() => resolveUnitPrice(line({ quantity: 1.5 }), B2C)).toThrow();
  });
});

describe("kupon", () => {
  const now = new Date("2026-11-15T12:00:00Z");
  const resolved = [resolveUnitPrice(line({ quantity: 3 }), B2C)];
  it("lejárt, inaktív, elfogyott, minimum alatti", () => {
    expect(checkCoupon(coupon({ validUntil: new Date("2026-01-01") }), resolved, B2C, now)).toMatchObject({ ok: false });
    expect(checkCoupon(coupon({ isActive: false }), resolved, B2C, now)).toMatchObject({ ok: false });
    expect(checkCoupon(coupon({ maxUses: 5, usedCount: 5 }), resolved, B2C, now)).toMatchObject({ ok: false });
    expect(checkCoupon(coupon({ minOrderNet: 50_000 }), resolved, B2C, now)).toMatchObject({ ok: false });
    expect(checkCoupon(coupon({ perUserLimit: 1, userUsedCount: 1 }), resolved, B2C, now)).toMatchObject({ ok: false });
  });
  it("B2C-only kupon partnernél nem érvényes", () => {
    expect(checkCoupon(coupon({ b2cOnly: true }), resolved, { customerType: "B2B" }, now)).toMatchObject({ ok: false });
  });
  it("kategóriára szűkített kupon", () => {
    expect(checkCoupon(coupon({ categoryIds: ["c-other"] }), resolved, B2C, now)).toMatchObject({ ok: false });
    expect(checkCoupon(coupon({ categoryIds: ["c-slim"] }), resolved, B2C, now)).toMatchObject({ ok: true, eligibleNet: 30_000 });
  });
});

describe("kedvezmény-elosztás", () => {
  it("az elosztott összeg pontosan egyezik", () => {
    const lines = [line({ variantId: "a", listPriceNet: 3333 }), line({ variantId: "b", listPriceNet: 3333 }), line({ variantId: "c", listPriceNet: 3334 })].map((l) => resolveUnitPrice(l, B2C));
    const alloc = allocateDiscount(lines, new Set(["a", "b", "c"]), 1001);
    expect(alloc.reduce((s, v) => s + v, 0)).toBe(1001);
  });
});

describe("kosár összesítés", () => {
  it("ÁFA tételenként, szállítással", () => {
    const t = calculateTotals({ lines: [line({ quantity: 2 })], ctx: B2C, shippingNet: 5_000 });
    expect(t.itemsNet).toBe(20_000);
    expect(t.vatAmount).toBe(5_400 + 1_350);
    expect(t.totalGross).toBe(20_000 + 5_000 + 6_750);
  });
  it("ismeretlen szállítási díj: nincs végösszeg, csak termék bruttó", () => {
    const t = calculateTotals({ lines: [line()], ctx: B2C, shippingNet: null });
    expect(t.totalGross).toBeNull();
    expect(t.itemsGross).toBe(12_700);
  });
  it("százalékos kupon", () => {
    const t = calculateTotals({ lines: [line({ quantity: 3 })], ctx: B2C, shippingNet: 0, coupon: coupon(), now: new Date("2026-11-15") });
    expect(t.discountNet).toBe(3_000);
    expect(t.totalGross).toBe(27_000 + 7_290);
  });
  it("fix kupon nem lehet nagyobb a jogosult összegnél", () => {
    const t = calculateTotals({ lines: [line()], ctx: B2C, shippingNet: 0, coupon: coupon({ type: "FIXED", value: 50_000 }) });
    expect(t.discountNet).toBe(10_000);
    expect(t.totalGross).toBe(0);
  });
  it("ingyenes szállítás kupon", () => {
    const t = calculateTotals({ lines: [line()], ctx: B2C, shippingNet: 8_000, coupon: coupon({ type: "FREE_SHIPPING", value: 0 }) });
    expect(t.shippingNet).toBe(0);
  });
  it("érvénytelen kupon indoklással, kedvezmény nélkül", () => {
    const t = calculateTotals({ lines: [line()], ctx: B2C, shippingNet: 0, coupon: coupon({ isActive: false }) });
    expect(t.coupon).toMatchObject({ applied: false });
    expect(t.discountNet).toBe(0);
  });
});

import { netForGross, gross as grossOf } from "../pricing/pricing";
describe("bruttó célár → nettó", () => {
  it("19 990 Ft bruttó pontosan elérhető 15 740 Ft nettóból", () => {
    expect(netForGross(19_990)).toEqual({ net: 15_740, gross: 19_990, exact: true });
  });
  it("minden 1 000–60 000 közötti bruttó célárhoz a kapott nettó bruttója legfeljebb 1 Ft-tal tér el", () => {
    for (let g = 1_000; g <= 60_000; g += 7) {
      const r = netForGross(g);
      expect(grossOf(r.net)).toBe(r.gross);
      expect(Math.abs(r.gross - g)).toBeLessThanOrEqual(1);
      if (r.exact) expect(r.gross).toBe(g);
    }
  });
});
