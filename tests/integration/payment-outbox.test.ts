import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { db } from "@/server/db";
import { handlePaymentEvent, placeOrder } from "@/server/services/checkout";
import { availableStock } from "@/server/services/catalog";
import { priceCart } from "@/server/services/cart";
import { stockOf } from "@/server/services/inventory";
import { outboxHealth, retryOrderJobs, runDueJobs } from "@/server/services/outbox";
import { issueMockInvoice } from "@/server/services/admin/orders";
import { MockInvoicingProvider } from "@/integrations/invoicing";
import { invoiceLinesForOrder } from "@/domain/invoicing/lines";
import { cartWith, checkoutBase, variantBySku } from "./helpers";

const withShipping = { ...checkoutBase, shippingMethodCode: "hazhozszallitas", paymentMethod: "mock_card" as const };
// 3 × 4 490 = 13 470 Ft nettó: a DEMO10 kupon (10 000 Ft-tól) érvényes, a szállítás (20 000 Ft alatt) fizetős
const SKU = "MB-CNDL-VAN-150";

// a tesztek rendelései foglalnak a közös demókészletből: a végén visszaállítjuk (más tesztfájlok is ebből rendelnek)
let stockSnapshot: Array<{ id: string; onHand: number; reserved: number }> = [];
beforeAll(async () => {
  const v = await variantBySku(SKU);
  stockSnapshot = await db.inventoryItem.findMany({ where: { variantId: v.id }, select: { id: true, onHand: true, reserved: true } });
  const inv = await db.inventoryItem.findFirstOrThrow({ where: { variantId: v.id, location: { isDefault: true } } });
  await db.inventoryItem.update({ where: { id: inv.id }, data: { onHand: inv.reserved + 100 } });
});
afterAll(async () => {
  for (const i of stockSnapshot) await db.inventoryItem.update({ where: { id: i.id }, data: { onHand: i.onHand, reserved: i.reserved } });
});

async function paidOrder(opts: { coupon?: string } = {}) {
  const cart = await cartWith([{ sku: SKU, qty: 3 }], opts);
  const res = await placeOrder(cart, null, withShipping);
  const order = await db.order.findUniqueOrThrow({ where: { id: res.orderId }, include: { payments: true, items: true } });
  return { order, ref: order.payments[0].providerRef! };
}

const countEmails = (orderId: string) => db.outboundEmail.count({ where: { relatedId: orderId, template: "payment_success" } });

afterEach(() => vi.restoreAllMocks());

describe("számla = rendelés (kedvezmény és szállítás)", () => {
  it("kuponos, kiszállításos rendelés: a számla végösszege a rendelés bruttója, a szállítás külön sor", async () => {
    const spy = vi.spyOn(MockInvoicingProvider.prototype, "issue");
    const { order, ref } = await paidOrder({ coupon: "DEMO10" });
    expect(order.discountNet).toBeGreaterThan(0);
    expect(order.shippingNet).toBeGreaterThan(0);
    await handlePaymentEvent(ref, "SUCCEEDED", {});
    const inv = await db.invoiceReference.findMany({ where: { orderId: order.id } });
    expect(inv).toHaveLength(1);
    expect(inv[0].totalGross).toBe(order.totalGross);
    expect(inv[0].issueKey).toBe(`invoice:${order.id}`);
    const sent = spy.mock.calls[0][0];
    expect(sent.lines.reduce((s, l) => s + l.grossAmount, 0)).toBe(order.totalGross);
    expect(sent.lines.find((l) => l.kind === "shipping")?.netAmount).toBe(order.shippingNet);
    expect(sent.lines.filter((l) => l.kind === "item").reduce((s, l) => s + l.discountNet, 0)).toBe(order.discountNet);
    expect(sent.idempotencyKey).toBe(`invoice:${order.id}`);
  });

  it("kézzel elrontott rendelésre (eltérő végösszeg) nem állít ki számlát", async () => {
    const { order } = await paidOrder();
    await db.order.update({ where: { id: order.id }, data: { status: "PAID", totalGross: order.totalGross! + 10 } });
    expect(() => invoiceLinesForOrder({ ...order, totalGross: order.totalGross! + 10 })).toThrow(/nem egyezne/);
    const owner = await db.user.findUniqueOrThrow({ where: { email: "tulajdonos@demo.webshop.test" } });
    await expect(issueMockInvoice(order.id, owner.id)).rejects.toThrow(/nem egyezne/);
    expect(await db.invoiceReference.count({ where: { orderId: order.id } })).toBe(0);
  });
});

describe("fizetési állapotváltás – atomikus, párhuzamos kézbesítésre biztonságos", () => {
  it("6 egyidejű SUCCEEDED webhook: egy PAID-átmenet, egy számla, egy e-mail", async () => {
    const spy = vi.spyOn(MockInvoicingProvider.prototype, "issue");
    const { order, ref } = await paidOrder();
    const results = await Promise.all(Array.from({ length: 6 }, () => handlePaymentEvent(ref, "SUCCEEDED", {})));
    expect(results.filter((r) => r.changed)).toHaveLength(1);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PAID");
    expect(await db.invoiceReference.count({ where: { orderId: order.id } })).toBe(1);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await countEmails(order.id)).toBe(1);
    expect(await db.orderEvent.count({ where: { orderId: order.id, type: "payment", message: { startsWith: "Sikeres" } } })).toBe(1);
    expect(await db.outboxJob.count({ where: { orderId: order.id, status: "DONE" } })).toBe(2);
  });

  it("késve érkező FAILED / CANCELLED nem írja vissza a sikeres fizetést", async () => {
    const { ref } = await paidOrder();
    await handlePaymentEvent(ref, "SUCCEEDED", {});
    const late = await handlePaymentEvent(ref, "FAILED", {});
    await handlePaymentEvent(ref, "CANCELLED", {});
    expect(late.changed).toBe(false);
    expect((await db.payment.findUniqueOrThrow({ where: { providerRef: ref } })).status).toBe("SUCCEEDED");
    expect(late.order.status).toBe("PAID");
  });

  it("sikertelen kísérlet után beérkező SUCCEEDED elfogadva", async () => {
    const { order, ref } = await paidOrder();
    await handlePaymentEvent(ref, "FAILED", {});
    expect((await handlePaymentEvent(ref, "SUCCEEDED", {})).changed).toBe(true);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PAID");
  });

  it("számlázó hiba: a fizetés könyvelve marad, a feladat megmarad; újrakézbesítés pótolja – pontosan egy számla", async () => {
    const real = MockInvoicingProvider.prototype.issue;
    const spy = vi.spyOn(MockInvoicingProvider.prototype, "issue").mockRejectedValueOnce(new Error("számlázó nem elérhető"));
    const { order, ref } = await paidOrder();

    const first = await handlePaymentEvent(ref, "SUCCEEDED", {});
    expect(first.changed).toBe(true);
    expect(first.order.status).toBe("PAID");
    expect(await db.invoiceReference.count({ where: { orderId: order.id } })).toBe(0);
    expect(await countEmails(order.id)).toBe(0); // az e-mail a számlára vár
    const job = await db.outboxJob.findUniqueOrThrow({ where: { key: `order.invoice:${order.id}` } });
    expect(job).toMatchObject({ status: "PENDING", attempts: 1, lastError: "számlázó nem elérhető" });
    expect(job.runAfter.getTime()).toBeGreaterThan(Date.now());

    // az újrakézbesítés a várakozási időn belül nem terheli újra a számlázót
    await handlePaymentEvent(ref, "SUCCEEDED", {});
    expect(spy).toHaveBeenCalledTimes(1);

    // várakozás letelt → újrakézbesítés pótolja
    spy.mockImplementation(real);
    await db.outboxJob.update({ where: { id: job.id }, data: { runAfter: new Date(Date.now() - 1000) } });
    const again = await handlePaymentEvent(ref, "SUCCEEDED", {});
    expect(again.changed).toBe(false);
    expect(await db.invoiceReference.count({ where: { orderId: order.id } })).toBe(1);
    expect(await countEmails(order.id)).toBe(1);

    // további újrapróbálás és admin-kiállítás sem hoz létre második számlát
    await retryOrderJobs(order.id);
    await handlePaymentEvent(ref, "SUCCEEDED", {});
    expect(await db.invoiceReference.count({ where: { orderId: order.id } })).toBe(1);
    expect(await countEmails(order.id)).toBe(1);
  });

  it("elfogyott próbálkozások: DEAD, az admin újraindítja", async () => {
    vi.spyOn(MockInvoicingProvider.prototype, "issue").mockRejectedValue(new Error("tartós hiba"));
    const { order, ref } = await paidOrder();
    await handlePaymentEvent(ref, "SUCCEEDED", {});
    await db.outboxJob.update({ where: { key: `order.invoice:${order.id}` }, data: { attempts: 8, runAfter: new Date(0) } });
    await retryOrderJobs(order.id); // attempts nullázódik, majd újra elbukik
    await db.outboxJob.update({ where: { key: `order.invoice:${order.id}` }, data: { attempts: 8, runAfter: new Date(0) } });
    await handlePaymentEvent(ref, "SUCCEEDED", {});
    expect((await db.outboxJob.findUniqueOrThrow({ where: { key: `order.invoice:${order.id}` } })).status).toBe("DEAD");
    vi.restoreAllMocks();
    const r = await retryOrderJobs(order.id);
    expect(r.pending).toBe(0);
    expect(await db.invoiceReference.count({ where: { orderId: order.id } })).toBe(1);
  });

  it("ütemezett futtató (outbox cron): az elakadt számla a várakozás lejárta után pótlódik; az állapot jelzi", async () => {
    vi.spyOn(MockInvoicingProvider.prototype, "issue").mockRejectedValueOnce(new Error("számlázó nem elérhető"));
    const { order, ref } = await paidOrder();
    await handlePaymentEvent(ref, "SUCCEEDED", {});
    expect(await db.invoiceReference.count({ where: { orderId: order.id } })).toBe(0);
    const before = await outboxHealth();
    expect(before.waiting).toBeGreaterThanOrEqual(1); // várakozik (backoff), még nem esedékes
    // a futtató a várakozási időn belül nem terheli a számlázót
    await runDueJobs(100);
    expect(await db.invoiceReference.count({ where: { orderId: order.id } })).toBe(0);
    // lejárt a várakozás → a következő ütemezett futás pótolja (webhook vagy admin nélkül)
    await db.outboxJob.updateMany({ where: { orderId: order.id }, data: { runAfter: new Date(Date.now() - 1000) } });
    expect((await outboxHealth()).due).toBeGreaterThanOrEqual(1);
    const r = await runDueJobs(100);
    expect(r.done).toBeGreaterThanOrEqual(2);
    expect(await db.invoiceReference.count({ where: { orderId: order.id } })).toBe(1);
    expect(await countEmails(order.id)).toBe(1);
    expect(await db.outboxJob.count({ where: { orderId: order.id, status: { not: "DONE" } } })).toBe(0);
  });

  it("eltérő összegű fizetés nem teszi fizetetté a rendelést", async () => {
    const { order, ref } = await paidOrder();
    await db.payment.update({ where: { providerRef: ref }, data: { amountGross: order.totalGross! - 1 } });
    await handlePaymentEvent(ref, "SUCCEEDED", {});
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PENDING_PAYMENT");
    expect(await db.outboxJob.count({ where: { orderId: order.id } })).toBe(0);
  });
});

describe("készletígéret – a foglalás a tranzakcióban dől el", () => {
  async function scarceVariant(onHand: number, extra: { leadTimeDays?: number } = {}) {
    const base = await variantBySku("MB-PMUG-MARBLE");
    const sku = `TST-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const v = await db.productVariant.create({ data: { productId: base.productId, sku, name: `Teszt ${sku}`, colorHex: base.colorHex, priceNet: 30_000, ...extra } });
    const loc = await db.stockLocation.findFirstOrThrow({ where: { isDefault: true } });
    await db.inventoryItem.create({ data: { variantId: v.id, locationId: loc.id, onHand } });
    return v;
  }
  const pickup = { ...checkoutBase, shippingMethodCode: "szemelyes-atvetel", paymentMethod: "mock_card" as const };

  it("utolsó darab, két egyidejű rendelés: pontosan egy sikerül, nincs túlfoglalás", async () => {
    const v = await scarceVariant(1);
    const [a, b] = [await cartWith([{ sku: v.sku, qty: 1 }]), await cartWith([{ sku: v.sku, qty: 1 }])];
    const results = await Promise.allSettled([placeOrder(a, null, pickup), placeOrder(b, null, pickup)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(String(rejected.reason)).toMatch(/Készlethiány/);
    expect(await stockOf(v.id)).toMatchObject({ onHand: 1, reserved: 1, available: 0 });
    expect(await db.orderItem.count({ where: { variantId: v.id } })).toBe(1);
  });

  it("elavult kosárár-olvasás: ha a készlet időközben elfogy, a rendelés visszagörgetődik (kupon, kosár érintetlen)", async () => {
    const v = await scarceVariant(2);
    const cart = await cartWith([{ sku: v.sku, qty: 2 }]);
    const other = await cartWith([{ sku: v.sku, qty: 1 }]);
    await placeOrder(other, null, pickup); // a másik vevő elviszi az egyiket
    await expect(placeOrder(cart, null, pickup)).rejects.toThrow(/Készlethiány/);
    expect(await db.cartItem.count({ where: { cartId: cart.id } })).toBe(1);
    expect(await stockOf(v.id)).toMatchObject({ reserved: 1 });
  });

  it("utánrendelhető tétel: a ténylegesen szabad mennyiséget foglalja, a többi beszerzésre vár", async () => {
    const v = await scarceVariant(2, { leadTimeDays: 10 });
    const res = await placeOrder(await cartWith([{ sku: v.sku, qty: 5 }]), null, pickup);
    expect(await stockOf(v.id)).toMatchObject({ reserved: 2, available: 0 });
    const notes = await db.orderEvent.findMany({ where: { orderId: res.orderId, type: "note" } });
    expect(notes.some((n) => n.message.includes("3 egység beszerzésre vár"))).toBe(true);
  });

  it("egy raktárhely: nem alapértelmezett helyen lévő készlet nem jelenik meg elérhetőként és nem foglalható", async () => {
    const v = await scarceVariant(0);
    const side = await db.stockLocation.create({ data: { code: `MASIK-${v.sku}`, name: "Másodlagos hely (teszt)" } });
    await db.inventoryItem.create({ data: { variantId: v.id, locationId: side.id, onHand: 50 } });
    const cart = await cartWith([{ sku: v.sku, qty: 1 }]);
    const priced = await priceCart(cart, null, null);
    expect(priced.items[0].available).toBe(0);
    expect(availableStock(cart.items[0].variant)).toBe(0);
    expect((await stockOf(v.id)).available).toBe(0);
    await expect(placeOrder(cart, null, pickup)).rejects.toThrow(/Készlethiány/);
  });
});
