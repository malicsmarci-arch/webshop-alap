import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { db } from "@/server/db";
import { placeOrder, handlePaymentEvent } from "@/server/services/checkout";
import { priceCart } from "@/server/services/cart";
import { changeOrderStatus, setShippingQuote } from "@/server/services/orders";
import { stockOf } from "@/server/services/inventory";
import { mockSignature, MockPaymentProvider } from "@/integrations/payment/mock";
import { cartWith, checkoutBase, sessionUser, variantBySku } from "./helpers";

describe("pénztár – végponttól végpontig (szolgáltatási szint)", () => {
  it("vendég rendelés házhozszállítással: foglal, fizet (mock), számláz (mock), e-mailt rögzít", async () => {
    const v = await variantBySku("MB-MUG-006");
    const before = await stockOf(v.id);
    const cart = await cartWith([{ sku: "MB-MUG-006", qty: 4 }]);
    const res = await placeOrder(cart, null, { ...checkoutBase, shippingMethodCode: "hazhozszallitas", paymentMethod: "mock_card" });
    expect(res.status).toBe("PENDING_PAYMENT");
    expect(res.redirectUrl).toMatch(/^\/fizetes\/teszt\//);
    const after = await stockOf(v.id);
    expect(after.reserved - before.reserved).toBe(4);

    const order = await db.order.findUniqueOrThrow({ where: { id: res.orderId }, include: { payments: true } });
    // 4 × 2 990 + 1 590 szállítás, ÁFA-val
    expect(order.itemsNet).toBe(11_960);
    expect(order.totalGross).toBe(11_960 + 1_590 + Math.round(11_960 * 0.27) + Math.round(1_590 * 0.27));
    expect(order.isTest).toBe(true);
    expect(await db.cartItem.count({ where: { cartId: cart.id } })).toBe(0);

    // aláírt webhook
    const ref = order.payments[0].providerRef!;
    const body = JSON.stringify({ providerRef: ref, status: "SUCCEEDED" });
    const ev = await new MockPaymentProvider().parseWebhook(body, mockSignature(body));
    await handlePaymentEvent(ev.providerRef, ev.status, ev.raw);
    const paid = await db.order.findUniqueOrThrow({ where: { id: res.orderId }, include: { invoices: true } });
    expect(paid.status).toBe("PAID");
    expect(paid.invoices[0].number).toMatch(/^TESZT-/);
    // idempotens
    await handlePaymentEvent(ev.providerRef, "SUCCEEDED", {});
    expect(await db.invoiceReference.count({ where: { orderId: res.orderId } })).toBe(1);
    expect(await db.outboundEmail.count({ where: { relatedId: res.orderId } })).toBeGreaterThanOrEqual(2);
  });

  it("hamis webhook-aláírást elutasít", async () => {
    await expect(new MockPaymentProvider().parseWebhook('{"providerRef":"x","status":"SUCCEEDED"}', "00".repeat(32))).rejects.toThrow();
  });

  it("egyedi szállítási ajánlat: fuvardíjra vár, majd admin megadja", async () => {
    const owner = await db.user.findUniqueOrThrow({ where: { email: "tulajdonos@demo.webshop.test" } });
    const cart = await cartWith([{ sku: "MB-CNDL-VAN-500", qty: 2 }]);
    const res = await placeOrder(cart, null, { ...checkoutBase, billing: { ...checkoutBase.billing, postalCode: "1052", city: "Budapest" }, shippingMethodCode: "egyedi-ajanlat", paymentMethod: "mock_card" });
    expect(res.status).toBe("AWAITING_SHIPPING_QUOTE");
    const o = await db.order.findUniqueOrThrow({ where: { id: res.orderId } });
    expect(o.totalGross).toBeNull();
    await setShippingQuote(o.id, 2_500, owner.id);
    const o2 = await db.order.findUniqueOrThrow({ where: { id: res.orderId } });
    expect(o2.status).toBe("PENDING_PAYMENT");
    expect(o2.totalGross).toBe(2 * 11_900 + 2_500 + Math.round(2 * 11_900 * 0.27) + Math.round(2_500 * 0.27));
  });

  it("csomagautomata 10 kg feletti küldeményre nem választható", async () => {
    const cart = await cartWith([{ sku: "MB-LAMP-WHT", qty: 6 }, { sku: "MB-JAR-500", qty: 10 }]); // 5,4 + 5,2 kg
    await expect(placeOrder(cart, null, { ...checkoutBase, shippingMethodCode: "csomagpont", paymentMethod: "mock_card" })).rejects.toThrow(/limitet/);
  });

  it("készlethiány átfutási idő nélkül: elutasít; kifutott változat: elutasít", async () => {
    const c1 = await cartWith([{ sku: "MB-PMUG-MARBLE", qty: 1 }]);
    await expect(placeOrder(c1, null, { ...checkoutBase, shippingMethodCode: "szemelyes-atvetel", paymentMethod: "mock_card" })).rejects.toThrow(/Készlethiány/);
    const c2 = await cartWith([{ sku: "MB-PMUG-BLACK", qty: 1 }]);
    await expect(placeOrder(c2, null, { ...checkoutBase, shippingMethodCode: "szemelyes-atvetel", paymentMethod: "mock_card" })).rejects.toThrow(/nem rendelhető/);
  });

  it("átfutási idős tétel készlet nélkül rendelhető (utánrendelés)", async () => {
    const c = await cartWith([{ sku: "MB-MUG-007", qty: 3 }]); // készlet nélküli, 7 napos átfutású változat
    const res = await placeOrder(c, null, { ...checkoutBase, shippingMethodCode: "szemelyes-atvetel", paymentMethod: "mock_card" });
    const ev = await db.orderEvent.findMany({ where: { orderId: res.orderId, type: "note" } });
    expect(ev.some((e) => e.message.includes("beszerzésre vár"))).toBe(true);
  });

  it("partner árlista és B2B kupon-tilalom", async () => {
    const partner = await sessionUser("partner@demo.webshop.test");
    const cart = await cartWith([{ sku: "MB-MUG-003", qty: 2 }], { coupon: "DEMO10" });
    const priced = await priceCart(cart, partner);
    expect(priced.ctx.customerType).toBe("B2B");
    expect(priced.totals.lines[0].unitPriceNet).toBe(2_990 - Math.round(2_990 * 0.2)); // vállalati árlista: bögre-kategória 20%
    expect(priced.totals.coupon?.applied).toBe(false);
  });

  it("megtekintő partneri szerepkör nem rendelhet", async () => {
    const viewer = await sessionUser("partner-megtekinto@demo.webshop.test");
    const cart = await cartWith([{ sku: "MB-TOWEL-1", qty: 1 }]);
    await expect(placeOrder(cart, viewer, { ...checkoutBase, shippingMethodCode: "szemelyes-atvetel", paymentMethod: "mock_card" })).rejects.toThrow(/Megtekintő/);
  });

  it("lemondás felszabadítja a foglalást; szállítás kiadja a készletet", async () => {
    const owner = await db.user.findUniqueOrThrow({ where: { email: "tulajdonos@demo.webshop.test" } });
    const v = await variantBySku("MB-BRUSH-5");
    const s0 = await stockOf(v.id);
    const c = await cartWith([{ sku: "MB-BRUSH-5", qty: 5 }]);
    const r = await placeOrder(c, null, { ...checkoutBase, shippingMethodCode: "szemelyes-atvetel", paymentMethod: "cash_on_pickup" });
    expect((await stockOf(v.id)).reserved).toBe(s0.reserved + 5);
    await changeOrderStatus(r.orderId, "CANCELLED", owner.id);
    expect((await stockOf(v.id)).reserved).toBe(s0.reserved);

    const c2 = await cartWith([{ sku: "MB-BRUSH-5", qty: 2 }]);
    const r2 = await placeOrder(c2, null, { ...checkoutBase, shippingMethodCode: "hazhozszallitas", paymentMethod: "mock_card" });
    const pay = await db.payment.findFirstOrThrow({ where: { orderId: r2.orderId } });
    await handlePaymentEvent(pay.providerRef!, "SUCCEEDED", {});
    await changeOrderStatus(r2.orderId, "PROCESSING", owner.id);
    await changeOrderStatus(r2.orderId, "READY_TO_SHIP", owner.id);
    await changeOrderStatus(r2.orderId, "SHIPPED", owner.id);
    const s2 = await stockOf(v.id);
    expect(s2.onHand).toBe(s0.onHand - 2);
    expect(s2.reserved).toBe(s0.reserved);
    await expect(changeOrderStatus(r2.orderId, "PENDING_PAYMENT", owner.id)).rejects.toThrow(/Nem engedélyezett/);
    const shipment = await db.shipment.findFirstOrThrow({ where: { orderId: r2.orderId } });
    expect(shipment.trackingCode).toMatch(/^TESZT-/);
  });

  it("kupon felhasználási keret: utolsó felhasználás után elfogy", async () => {
    await db.coupon.create({ data: { code: "EGYSZER", type: "FIXED", value: 1000, maxUses: 1 } });
    const c1 = await cartWith([{ sku: "MB-TOWEL-1", qty: 1 }], { coupon: "EGYSZER" });
    await placeOrder(c1, null, { ...checkoutBase, shippingMethodCode: "szemelyes-atvetel", paymentMethod: "mock_card" });
    const c2 = await cartWith([{ sku: "MB-TOWEL-1", qty: 1 }], { coupon: "EGYSZER" });
    const priced = await priceCart(c2, null);
    expect(priced.totals.coupon?.applied).toBe(false);
  });
});
