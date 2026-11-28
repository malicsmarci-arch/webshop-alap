import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { db } from "@/server/db";
import { placeOrder } from "@/server/services/checkout";
import { reconcilePendingPayments, syncPaymentState } from "@/server/services/payments";
import { retryOrderJobs } from "@/server/services/outbox";
import { INVOICE_UNCERTAIN_EVENT } from "@/server/services/invoicing";
import { resetPaymentProvider } from "@/integrations/payment";
import { POST as barionCallback } from "@/app/api/payments/webhook/barion/route";
import { startFakeBarion, startFakeBrevo, startFakeSzamlazz } from "../fakes/providers";
import { cartWith, checkoutBase } from "./helpers";

/**
 * Valódi szolgáltatói adapterek (Barion, Számlázz.hu, Brevo) végpontig – hamis szolgáltatói
 * szerverekkel, valódi kulcs és hálózat nélkül. A kulcsok itt generált tesztértékek.
 */
const POS_KEY = "0b5fe3b7-7f43-4cf2-9b1a-6c0f1f0d2a11";
const AGENT_KEY = "fake-agent-key-0123456789abcdef";
const BREVO_KEY = "xkeysib-fake-0123456789abcdef0123456789";

let barion: Awaited<ReturnType<typeof startFakeBarion>>;
let szamlazz: Awaited<ReturnType<typeof startFakeSzamlazz>>;
let brevo: Awaited<ReturnType<typeof startFakeBrevo>>;
const saved = { ...process.env };
const SKU = "MB-CNDL-ROSE-150";
// a tesztek rendelései foglalnak a közös demókészletből: a végén visszaállítjuk (más tesztfájlok is ebből rendelnek)
let stockSnapshot: Array<{ id: string; onHand: number; reserved: number }> = [];

beforeAll(async () => {
  const variant = await db.productVariant.findFirstOrThrow({ where: { sku: SKU } });
  stockSnapshot = await db.inventoryItem.findMany({ where: { variantId: variant.id }, select: { id: true, onHand: true, reserved: true } });
  const inv = await db.inventoryItem.findFirstOrThrow({ where: { variantId: variant.id, location: { isDefault: true } } });
  await db.inventoryItem.update({ where: { id: inv.id }, data: { onHand: inv.reserved + 100 } });
  [barion, szamlazz, brevo] = await Promise.all([startFakeBarion(POS_KEY), startFakeSzamlazz(AGENT_KEY), startFakeBrevo(BREVO_KEY)]);
  Object.assign(process.env, {
    APP_URL: "https://bolt.example.test",
    PAYMENT_PROVIDER: "barion",
    BARION_API_BASE: barion.url,
    BARION_POS_KEY: POS_KEY,
    BARION_PAYEE: "penztar@example.test",
    INVOICING_PROVIDER: "szamlazzhu",
    SZAMLAZZ_API_URL: `${szamlazz.url}/szamla/`,
    SZAMLAZZ_AGENT_KEY: AGENT_KEY,
    SZAMLAZZ_NOT_FOUND_CODES: "7",
    EMAIL_PROVIDER: "brevo",
    BREVO_API_BASE: `${brevo.url}/v3`,
    BREVO_API_KEY: BREVO_KEY,
    EMAIL_FROM: "MINTABOLT <rendeles@example.test>",
    PROVIDER_TIMEOUT_MS: "800",
  });
  resetPaymentProvider();
});
afterAll(async () => {
  for (const i of stockSnapshot) await db.inventoryItem.update({ where: { id: i.id }, data: { onHand: i.onHand, reserved: i.reserved } });
  process.env = saved;
  resetPaymentProvider();
  await Promise.all([barion.close(), szamlazz.close(), brevo.close()]);
});
beforeEach(() => {
  barion.calls.length = 0;
});

const card = { ...checkoutBase, shippingMethodCode: "hazhozszallitas", paymentMethod: "mock_card" as const };

async function order(billingName = checkoutBase.billing.name) {
  const cart = await cartWith([{ sku: SKU, qty: 2 }]);
  const res = await placeOrder(cart, null, { ...card, billing: { ...checkoutBase.billing, name: billingName } });
  const o = await db.order.findUniqueOrThrow({ where: { id: res.orderId }, include: { payments: true } });
  return { order: o, paymentId: o.payments[0].providerRef!, redirectUrl: res.redirectUrl };
}

const callback = (body: string, type = "application/x-www-form-urlencoded") =>
  barionCallback(new Request("https://bolt.example.test/api/payments/webhook/barion", { method: "POST", headers: { "content-type": type }, body }));

describe("Barion – fizetésindítás, visszahívás, állapot-lekérdezés", () => {
  it("indítás: a Barion fizetőoldalára irányít, a kérés a rendelés adataival megy (abszolút visszatérési cím)", async () => {
    const { order: o, paymentId, redirectUrl } = await order();
    expect(redirectUrl).toBe(`${barion.url}/Pay?Id=${paymentId}`);
    const req = barion.payments.get(paymentId)!.request as Record<string, unknown> & { Transactions: Array<{ Total: number; Payee: string; Items: Array<{ ItemTotal: number }> }> };
    expect(req.Currency).toBe("HUF");
    expect(req.PaymentType).toBe("Immediate");
    expect(req.Transactions[0].Total).toBe(o.totalGross);
    expect(req.Transactions[0].Items[0].ItemTotal).toBe(o.totalGross);
    expect(req.Transactions[0].Payee).toBe("penztar@example.test");
    expect(req.RedirectUrl).toMatch(new RegExp(`^https://bolt\\.example\\.test/rendeles/${o.number}\\?t=`));
    expect(req.CallbackUrl).toBe("https://bolt.example.test/api/payments/webhook/barion");
    expect(o.payments[0]).toMatchObject({ provider: "barion", status: "PENDING", amountGross: o.totalGross, isTest: true });
  });

  it("folyamatban lévő fizetés visszahívása: nincs állapotváltás; sikeres: PAID + Számlázz.hu számla + Brevo levél – egyszer", async () => {
    const { order: o, paymentId } = await order();
    let res = await callback(`PaymentId=${paymentId}`);
    expect(res.status).toBe(200);
    expect((await res.json()).changed).toBe(false);
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("PENDING_PAYMENT");

    barion.setStatus(paymentId, "Succeeded");
    res = await callback(`PaymentId=${paymentId}`);
    expect(res.status).toBe(200);
    expect((await res.json()).changed).toBe(true);
    const after = await db.order.findUniqueOrThrow({ where: { id: o.id }, include: { invoices: true, payments: true } });
    expect(after.status).toBe("PAID");
    expect(after.payments[0].status).toBe("SUCCEEDED");
    expect(after.payments[0].rawResponse).toMatchObject({ provider: "barion", Status: "Succeeded", Total: o.totalGross });

    const inv = szamlazz.invoices.filter((i) => i.orderNumber === o.number);
    expect(inv).toHaveLength(1);
    expect(inv[0].gross).toBe(o.totalGross);
    expect(after.invoices).toHaveLength(1);
    expect(after.invoices[0]).toMatchObject({ provider: "szamlazzhu", number: inv[0].number, totalGross: o.totalGross, isTest: true });

    const mails = brevo.delivered.filter((m) => m.body.tags?.includes("payment_success") && m.body.subject.includes(o.number));
    expect(mails).toHaveLength(1);
    expect(mails[0].body.headers).toMatchObject({ "X-Sib-Sandbox": "drop", IdempotencyKey: `order.payment_email:${o.id}` });
    expect(mails[0].body.htmlContent).toContain(inv[0].number);
    expect(mails[0].body.sender).toEqual({ name: "MINTABOLT", email: "rendeles@example.test" });
    const logged = await db.outboundEmail.findFirstOrThrow({ where: { relatedId: o.id, template: "payment_success" } });
    expect(logged).toMatchObject({ provider: "brevo", status: "sent", externalId: mails[0].messageId });

    // újrakézbesített visszahívás: nincs második számla / levél
    res = await callback(JSON.stringify({ PaymentId: paymentId }), "application/json");
    expect(res.status).toBe(200);
    expect(szamlazz.invoices.filter((i) => i.orderNumber === o.number)).toHaveLength(1);
    expect(brevo.delivered.filter((m) => m.body.tags?.includes("payment_success") && m.body.subject.includes(o.number))).toHaveLength(1);
  });

  it("ismeretlen vagy érvénytelen azonosító: 404 / 400, és nincs kimenő hívás a Barion felé", async () => {
    expect((await callback("PaymentId=0123456789abcdef0123456789abcdef")).status).toBe(404);
    expect((await callback("PaymentId=nem-guid")).status).toBe(400);
    expect((await callback("")).status).toBe(400);
    expect(barion.calls).toHaveLength(0);
  });

  it("a Barion eltérő összeget jelez sikeresnek: a rendelés NEM lesz fizetett, kézi egyeztetés", async () => {
    const { order: o, paymentId } = await order();
    barion.setReportedTotal(paymentId, o.totalGross! - 1000);
    barion.setStatus(paymentId, "Succeeded");
    expect((await callback(`PaymentId=${paymentId}`)).status).toBe(200);
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("PENDING_PAYMENT");
    const ev = await db.orderEvent.findMany({ where: { orderId: o.id, type: "payment" } });
    expect(ev.map((e) => e.message).join(" ")).toMatch(/kézi egyeztetés/);
    expect(szamlazz.invoices.filter((i) => i.orderNumber === o.number)).toHaveLength(0);
  });

  it("megszakított fizetés → CANCELLED; később sikeres → PAID (a pénz megérkezett)", async () => {
    const { order: o, paymentId } = await order();
    barion.setStatus(paymentId, "Canceled");
    await callback(`PaymentId=${paymentId}`);
    expect((await db.payment.findUniqueOrThrow({ where: { providerRef: paymentId } })).status).toBe("CANCELLED");
    barion.setStatus(paymentId, "Succeeded");
    await callback(`PaymentId=${paymentId}`);
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("PAID");
  });

  it("visszatérés a fizetőoldalról és elmaradt visszahívás pótlása (ütemezett lekérdezés)", async () => {
    const a = await order();
    barion.setStatus(a.paymentId, "Succeeded");
    expect(await syncPaymentState(a.paymentId)).toMatchObject({ synced: true, status: "SUCCEEDED", changed: true });
    expect(await syncPaymentState(a.paymentId)).toMatchObject({ synced: false, reason: "final" });

    const b = await order();
    barion.setStatus(b.paymentId, "Succeeded");
    // friss fizetést a pótló futás még nem kérdez le (a visszahívásnak van ideje megérkezni)
    let r = await reconcilePendingPayments();
    expect((await db.order.findUniqueOrThrow({ where: { id: b.order.id } })).status).toBe("PENDING_PAYMENT");
    await db.payment.update({ where: { providerRef: b.paymentId }, data: { createdAt: new Date(Date.now() - 10 * 60_000) } });
    r = await reconcilePendingPayments();
    expect(r.changed).toBeGreaterThanOrEqual(1);
    expect((await db.order.findUniqueOrThrow({ where: { id: b.order.id } })).status).toBe("PAID");
  });
});

describe("Számlázz.hu – egy rendelés = legfeljebb egy számla", () => {
  async function paid(name?: string) {
    const o = await order(name);
    barion.setStatus(o.paymentId, "Succeeded");
    await callback(`PaymentId=${o.paymentId}`);
    return o;
  }
  const invoicesOf = (n: string) => szamlazz.invoices.filter((i) => i.orderNumber === n);

  it("XML: rendelésszám, vevő (escape-elve), fizetési mód, tételek = rendelés bruttó; a kulcs nem kerül naplóba", async () => {
    const { order: o } = await paid("Kovács & <Társa> Kft.");
    const [inv] = invoicesOf(o.number);
    expect(inv.xml).toContain(`<rendelesSzam>${o.number}</rendelesSzam>`);
    expect(inv.xml).toContain("<nev>Kovács &amp; &lt;Társa&gt; Kft.</nev>");
    expect(inv.xml).toContain("<fizmod>Bankkártya</fizmod>");
    expect(inv.xml).toContain("<fizetve>true</fizetve>");
    expect(inv.xml).toContain("<valaszVerzio>2</valaszVerzio>");
    expect(inv.gross).toBe(o.totalGross);
    expect(inv.xml.indexOf("<beallitasok>")).toBeLessThan(inv.xml.indexOf("<fejlec>"));
    expect(inv.xml.indexOf("<fejlec>")).toBeLessThan(inv.xml.indexOf("<vevo>"));
    expect(inv.xml.indexOf("<vevo>")).toBeLessThan(inv.xml.indexOf("<tetelek>"));
    const events = await db.orderEvent.findMany({ where: { orderId: o.id } });
    expect(JSON.stringify(events)).not.toContain(AGENT_KEY);
  });

  it("időtúllépés, de a számla elkészült: az újrapróbálás rendelésszám alapján megtalálja – nincs második számla", async () => {
    szamlazz.delayNextCreate(2000);
    const { order: o } = await paid();
    expect(invoicesOf(o.number)).toHaveLength(1); // a szolgáltatónál létrejött
    expect(await db.invoiceReference.count({ where: { orderId: o.id } })).toBe(0); // nálunk még nincs rögzítve
    expect(await db.orderEvent.count({ where: { orderId: o.id, type: INVOICE_UNCERTAIN_EVENT } })).toBe(1);
    await new Promise((r) => setTimeout(r, 1500)); // a késleltetett válasz lezárul

    await retryOrderJobs(o.id);
    expect(invoicesOf(o.number)).toHaveLength(1);
    const refs = await db.invoiceReference.findMany({ where: { orderId: o.id } });
    expect(refs).toHaveLength(1);
    expect(refs[0].number).toBe(invoicesOf(o.number)[0].number);
    expect((await db.orderEvent.findMany({ where: { orderId: o.id, type: "note" } })).map((e) => e.message).join(" ")).toMatch(/már létezett/);
    expect(await db.outboundEmail.count({ where: { relatedId: o.id, template: "payment_success" } })).toBe(1);
  });

  it("bizonytalan kimenet + a lekérdezés sem dönt (503): nem állít ki újat, a feladat vár", async () => {
    szamlazz.delayNextCreate(2000);
    const { order: o } = await paid();
    await new Promise((r) => setTimeout(r, 1500));
    szamlazz.failQueries(1);
    await retryOrderJobs(o.id);
    expect(invoicesOf(o.number)).toHaveLength(1);
    expect(await db.invoiceReference.count({ where: { orderId: o.id } })).toBe(0);
    const job = await db.outboxJob.findUniqueOrThrow({ where: { key: `order.invoice:${o.id}` } });
    expect(job.status).toBe("PENDING");
    expect(job.lastError).toMatch(/bizonytalan/);
    // a lekérdezés helyreáll → megtalálja, rögzíti
    await retryOrderJobs(o.id);
    expect(await db.invoiceReference.count({ where: { orderId: o.id } })).toBe(1);
    expect(invoicesOf(o.number)).toHaveLength(1);
  });

  it("egyértelmű elutasítás: nincs számla, nincs „bizonytalan” jelölés; az újrapróbálás kiállítja", async () => {
    szamlazz.rejectNextCreate("Hibás adószám");
    const { order: o } = await paid();
    expect(invoicesOf(o.number)).toHaveLength(0);
    expect(await db.orderEvent.count({ where: { orderId: o.id, type: INVOICE_UNCERTAIN_EVENT } })).toBe(0);
    expect((await db.outboxJob.findUniqueOrThrow({ where: { key: `order.invoice:${o.id}` } })).lastError).toMatch(/elutasítva/);
    await retryOrderJobs(o.id);
    expect(invoicesOf(o.number)).toHaveLength(1);
    expect(await db.invoiceReference.count({ where: { orderId: o.id } })).toBe(1);
  });
});

describe("Brevo – hibakezelés", () => {
  it("átmeneti 503: a visszaigazoló levél feladata újrapróbálható, és végül pontosan egy levél megy", async () => {
    const o = await order();
    barion.setStatus(o.paymentId, "Succeeded");
    brevo.failNext(1);
    await callback(`PaymentId=${o.paymentId}`);
    const job = await db.outboxJob.findUniqueOrThrow({ where: { key: `order.payment_email:${o.order.id}` } });
    expect(job.status).toBe("PENDING");
    expect(job.lastError).toMatch(/brevo: küldés elutasítva \(HTTP 503/);
    await retryOrderJobs(o.order.id);
    expect(brevo.delivered.filter((m) => m.body.tags?.includes("payment_success") && m.body.subject.includes(o.order.number))).toHaveLength(1);
    expect(JSON.stringify(await db.outboxJob.findMany({ where: { orderId: o.order.id } }))).not.toContain(BREVO_KEY);
  });
});
