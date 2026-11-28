import { describe, expect, it } from "vitest";
import { calculateTotals, type CouponInput, type PriceLineInput } from "../pricing/pricing";
import { InvoiceMismatchError, invoiceLinesForOrder, type InvoiceOrderSnapshot } from "../invoicing/lines";

const B2C = { customerType: "B2C" as const };
const now = new Date("2026-11-15T12:00:00Z");
const line = (o: Partial<PriceLineInput>): PriceLineInput => ({ variantId: "v1", categoryId: "c-slim", quantity: 1, listPriceNet: 10_000, vatRate: 27, ...o });
const coupon = (o: Partial<CouponInput> = {}): CouponInput => ({ code: "K", type: "PERCENT", value: 10, usedCount: 0, categoryIds: [], b2cOnly: false, isActive: true, ...o });

/** A pénztár pontosan így írja a rendelést (checkout.ts) – ebből készül a számla. */
function orderFrom(t: ReturnType<typeof calculateTotals>): InvoiceOrderSnapshot {
  return {
    number: "VRL-T-1",
    itemsNet: t.itemsNet,
    discountNet: t.discountNet,
    shippingNet: t.shippingNet,
    vatAmount: t.vatAmount,
    totalGross: t.totalGross,
    items: t.lines.map((l, i) => ({ name: `Tétel ${i}`, quantity: l.quantity, unitPriceNet: l.unitPriceNet, lineNet: l.lineNet - l.discountNet, vatRate: l.vatRate })),
  };
}

describe("számla = rendelés", () => {
  const cases: Array<[string, Parameters<typeof calculateTotals>[0]]> = [
    ["kedvezmény nélkül, szállítással", { lines: [line({ quantity: 4, listPriceNet: 23_900 })], ctx: B2C, shippingNet: 14_900 }],
    ["százalékos kupon + szállítás, több sor (kerekítés)", { lines: [line({ quantity: 3, listPriceNet: 23_917 }), line({ variantId: "v2", quantity: 7, listPriceNet: 1_333 }), line({ variantId: "v3", categoryId: "c-acc", quantity: 1, listPriceNet: 999 })], ctx: B2C, shippingNet: 14_900, coupon: coupon({ value: 13 }), now }],
    ["fix összegű kupon kategóriára szűkítve", { lines: [line({ quantity: 2, listPriceNet: 24_900 }), line({ variantId: "v2", categoryId: "c-acc", quantity: 5, listPriceNet: 1_490 })], ctx: B2C, shippingNet: 9_900, coupon: coupon({ type: "FIXED", value: 7_777, categoryIds: ["c-slim"] }), now }],
    ["ingyenes szállítás kupon", { lines: [line({ quantity: 2 })], ctx: B2C, shippingNet: 14_900, coupon: coupon({ type: "FREE_SHIPPING", value: 0 }), now }],
    ["személyes átvétel (0 Ft szállítás)", { lines: [line({ quantity: 1, listPriceNet: 11_111 })], ctx: B2C, shippingNet: 0 }],
  ];
  for (const [name, input] of cases) {
    it(name, () => {
      const t = calculateTotals(input);
      const { lines, totals } = invoiceLinesForOrder(orderFrom(t));
      expect(totals.gross).toBe(t.totalGross);
      expect(totals.net).toBe(t.totalNet);
      expect(totals.vat).toBe(t.vatAmount);
      expect(lines.some((l) => l.kind === "shipping")).toBe((t.shippingNet ?? 0) > 0);
      expect(lines.filter((l) => l.kind === "item").reduce((s, l) => s + l.discountNet, 0)).toBe(t.discountNet);
    });
  }

  it("a régi hiba: kedvezmény és szállítás nélküli sorok eltérő végösszeget adnának", () => {
    const t = calculateTotals(cases[1][1]);
    const naive = t.lines.reduce((s, l) => s + l.unitPriceNet * l.quantity + Math.round((l.unitPriceNet * l.quantity * l.vatRate) / 100), 0);
    expect(naive).not.toBe(t.totalGross);
  });

  it("eltérő rendelésre nem állít ki számlát", () => {
    const o = orderFrom(calculateTotals(cases[0][1]));
    expect(() => invoiceLinesForOrder({ ...o, totalGross: o.totalGross! + 1 })).toThrow(InvoiceMismatchError);
    expect(() => invoiceLinesForOrder({ ...o, vatAmount: o.vatAmount - 1 })).toThrow(InvoiceMismatchError);
  });

  it("nem végleges végösszegre (fuvardíj-ajánlatra vár) nem állít ki számlát", () => {
    const o = orderFrom(calculateTotals({ ...cases[0][1], shippingNet: null }));
    expect(() => invoiceLinesForOrder(o)).toThrow(/nem végleges/);
  });
});
