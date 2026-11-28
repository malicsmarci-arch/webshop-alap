/**
 * ÜZLETI FOLYAMAT-AUDIT (A–C) – szintetikus adatokkal, KÉZZEL előre kiszámolt
 * elvárt értékekkel (nettó/bruttó, 27% ÁFA tételenként kerekítve, mennyiségi és
 * partneri kedvezmény, szállítási szabályok, készlet). Regressziós tesztként is megmarad.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { db } from "@/server/db";
import { placeOrder, handlePaymentEvent } from "@/server/services/checkout";
import { priceCart } from "@/server/services/cart";
import { changeOrderStatus } from "@/server/services/orders";
import { stockOf } from "@/server/services/inventory";
import { shippingOptions } from "@/server/services/shipping";
import { pricingContextFor } from "@/server/services/pricing-context";
import { registerPartner } from "@/server/services/partner";
import { setPartnerStatus, updatePartnerCommercial } from "@/server/services/admin/partners";
import { cartWith, checkoutBase, sessionUser, variantBySku } from "./helpers";

const VAT = (net: number) => Math.round(net * 0.27);
const owner = () => db.user.findUniqueOrThrow({ where: { email: "tulajdonos@demo.webshop.test" } });

describe("A) Lakossági vásárlás – nettó/bruttó, 27% ÁFA, szállítás, készlet", () => {
  it("3 bögre + 1 szatyor vidékre, házhozszállítással", async () => {
    const gel = await variantBySku("MB-MUG-001");
    const top = await variantBySku("MB-BAG-S");
    const s0g = await stockOf(gel.id);
    const s0t = await stockOf(top.id);
    const cart = await cartWith([{ sku: "MB-MUG-001", qty: 3 }, { sku: "MB-BAG-S", qty: 1 }]);

    // szállítási szabályok erre a kosárra (8360: országos zóna)
    const priced = await priceCart(cart, null);
    const opts = await shippingOptions(priced.shippingItems, "8360", priced.totals.itemsNet);
    expect(opts.find((o) => o.code === "csomagpont")).toMatchObject({ available: true, priceNet: 990, isDemoRate: true });
    expect(opts.find((o) => o.code === "hazhozszallitas")).toMatchObject({ available: true, priceNet: 1_590, isDemoRate: true });
    expect(opts.find((o) => o.code === "budapesti-kiszallitas")).toMatchObject({ available: false }); // csak budapesti zónában
    expect(opts.find((o) => o.code === "szemelyes-atvetel")).toMatchObject({ available: true, priceNet: 0 });
    expect(opts.find((o) => o.code === "egyedi-ajanlat")).toMatchObject({ available: true, requiresQuote: true, priceNet: null });

    const res = await placeOrder(cart, null, { ...checkoutBase, shippingMethodCode: "hazhozszallitas", paymentMethod: "mock_card" });
    const o = await db.order.findUniqueOrThrow({ where: { id: res.orderId }, include: { items: true, payments: true } });

    // kézi számítás: 3 × 2 990 = 8 970 (ÁFA 2 421,9 → 2 422); 1 × 2 990 = 2 990 (ÁFA 807,3 → 807); szállítás 1 590 (ÁFA 429)
    expect(o.itemsNet).toBe(11_960);
    expect(o.items.map((i) => i.lineNet).sort((a, b) => a - b)).toEqual([2_990, 8_970]);
    expect(o.vatAmount).toBe(2_422 + 807 + 429);
    expect(o.totalGross).toBe(11_960 + 1_590 + 2_422 + 807 + 429); // = 17 208
    expect(o.totalGross).toBe(17_208);
    expect(o.payments[0].amountGross).toBe(17_208);

    // fizetés → feldolgozás → feladás: a készlet kiadása és a foglalás feloldása
    await handlePaymentEvent(o.payments[0].providerRef!, "SUCCEEDED", {});
    const admin = await owner();
    await changeOrderStatus(o.id, "PROCESSING", admin.id);
    await changeOrderStatus(o.id, "READY_TO_SHIP", admin.id);
    await changeOrderStatus(o.id, "SHIPPED", admin.id);
    expect((await stockOf(gel.id)).onHand).toBe(s0g.onHand - 3);
    expect((await stockOf(top.id)).onHand).toBe(s0t.onHand - 1);
    expect((await stockOf(gel.id)).reserved).toBe(s0g.reserved);
  });

  it("mennyiségi kedvezmény (10 csomagtól 10%), ingyenes szállítási küszöbök, budapesti kiszállítás", async () => {
    const cart = await cartWith([{ sku: "MB-PEN-10", qty: 10 }]);
    const p = await priceCart(cart, null);
    expect(p.totals.lines[0].unitPriceNet).toBe(1_791); // 1 990 × 0,90
    expect(p.totals.itemsNet).toBe(17_910);
    const opts = await shippingOptions(p.shippingItems, "6720", p.totals.itemsNet);
    expect(opts.find((o) => o.code === "csomagpont")?.priceNet).toBe(0); // 15 000 Ft nettó felett ingyenes
    expect(opts.find((o) => o.code === "hazhozszallitas")?.priceNet).toBe(1_590); // 20 000 Ft nettó alatt fizetős
    const bp = await shippingOptions(p.shippingItems, "1052", p.totals.itemsNet);
    expect(bp.find((o) => o.code === "budapesti-kiszallitas")).toMatchObject({ available: true, priceNet: 1_990 });
  });

  it("csomagautomatába csak 10 kg alatti küldemény mehet", async () => {
    const heavy = [{ variantId: "x", quantity: 12, lengthMm: 230, widthMm: 200, thicknessMm: 110, weightGrams: 900, fragile: false }];
    const opts = await shippingOptions(heavy, "6720", 154_800);
    expect(opts.find((o) => o.code === "csomagpont")?.available).toBe(false);
    expect(opts.find((o) => o.code === "hazhozszallitas")).toMatchObject({ available: true, priceNet: 0 });
  });
});

describe("C) B2B partner: regisztráció → jóváhagyás → egyedi árak → rendelés", () => {
  it("vállalati partner 20%-os bögre-kategória-kedvezménnyel, átutalással", async () => {
    const reg = await registerPartner({
      companyName: "Audit Kereskedelmi Kft. (fiktív)", taxNumber: "34567898-2-20", type: "BUSINESS",
      billing: { postalCode: "6720", city: "Szeged", street: "Audit utca 1." },
      contactName: "Audit Partner", email: "audit-partner@demo.webshop.test", phone: "+36 30 765 4321",
      password: "Audit-jelszo-2026", privacy: true, terms: true,
    });
    expect(reg.account.status).toBe("PENDING");
    expect((await pricingContextFor(await sessionUser("audit-partner@demo.webshop.test"))).customerType).toBe("B2C"); // jóváhagyás előtt nincs partneri ár

    const admin = await owner();
    const pl = await db.priceList.findFirstOrThrow({ where: { name: "Vállalati partner (DEMÓ)" } });
    await setPartnerStatus(reg.account.id, "APPROVED", admin.id);
    await updatePartnerCommercial(reg.account.id, { priceListId: pl.id, paymentTermsDays: 8 }, admin.id);
    const partner = await sessionUser("audit-partner@demo.webshop.test");

    const cart = await cartWith([{ sku: "MB-MUG-002", qty: 10 }, { sku: "MB-CNDL-VAN-150", qty: 2 }], { userId: partner.id });
    const p = await priceCart(cart, partner);
    expect(p.ctx.customerType).toBe("B2B");
    expect(p.totals.lines[0]).toMatchObject({ unitPriceNet: 2_392, rule: "pricelist_category" }); // 2 990 × 0,80
    expect(p.totals.lines[1]).toMatchObject({ unitPriceNet: 4_041, rule: "pricelist_default" }); // 4 490 × 0,90

    const res = await placeOrder(cart, partner, { ...checkoutBase, email: partner.email, shippingMethodCode: "hazhozszallitas", paymentMethod: "bank_transfer", taxNumber: "34567898-2-20" });
    expect(res.status).toBe("AWAITING_TRANSFER");
    const o = await db.order.findUniqueOrThrow({ where: { id: res.orderId } });
    const net = 10 * 2_392 + 2 * 4_041; // 32 002 → 20 000 Ft felett ingyenes szállítás
    expect(o.customerType).toBe("B2B");
    expect(o.itemsNet).toBe(net);
    expect(o.shippingNet).toBe(0);
    expect(o.totalGross).toBe(net + VAT(23_920) + VAT(8_082));
    expect(o.businessAccountId).toBe(reg.account.id);
  });
});
