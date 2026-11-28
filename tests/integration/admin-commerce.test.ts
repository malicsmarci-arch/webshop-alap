import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { db } from "@/server/db";
import { priceCart } from "@/server/services/cart";
import { pricingContextFor } from "@/server/services/pricing-context";
import { resolveUnitPrice, calculateTotals } from "@/domain/pricing/pricing";
import { setPartnerStatus, updatePartnerCommercial } from "@/server/services/admin/partners";
import { createPriceList, deletePriceListEntry, previewPrices, upsertPriceListEntry } from "@/server/services/admin/pricelists";
import { createCoupon, listCoupons, updateCoupon } from "@/server/services/admin/marketing";
import { setIntegrationMode } from "@/server/services/admin/integrations";
import { changeStaffRole, createStaffUser, setStaffActive } from "@/server/services/admin/users";
import { saveContent } from "@/server/services/admin/content";
import { changeReturnStatus, createReturn } from "@/server/services/admin/returns";
import { issueMockInvoice } from "@/server/services/admin/orders";
import { stockOf } from "@/server/services/inventory";
import { LIVE_LOCKED_MESSAGE } from "@/domain/integrations/modes";
import { cartWith, sessionUser, variantBySku } from "./helpers";

const uid = () => Math.random().toString(36).slice(2, 8);
const owner = () => db.user.findUniqueOrThrow({ where: { email: "tulajdonos@demo.webshop.test" } });

/** Saját, izolált partnerfiók – a seed partnereit nem módosítjuk (más tesztek is használják). */
async function freshPartner(status: "PENDING" | "APPROVED" = "PENDING") {
  const id = uid();
  const acc = await db.businessAccount.create({ data: { companyName: `Teszt Partner ${id} Kft.`, taxNumber: "12345676-2-20", type: "BUSINESS", status, billingAddress: { city: "Teszt" }, isDemo: true } });
  const user = await db.user.create({ data: { email: `partner-${id}@demo.webshop.test`, name: `Teszt Partner ${id}`, passwordHash: "x", kind: "PARTNER", isDemo: true } });
  await db.partnerMember.create({ data: { userId: user.id, businessAccountId: acc.id, role: "ADMIN" } });
  return { acc, user };
}

const cleanups: Array<() => Promise<unknown>> = [];
afterAll(async () => {
  for (const c of cleanups.reverse()) await c().catch(() => {});
});

describe("admin – partnerek és árlisták", () => {
  it("partner jóváhagyása: állapot, audit, demó e-mail", async () => {
    const o = await owner();
    const { acc, user } = await freshPartner();
    const res = await setPartnerStatus(acc.id, "APPROVED", o.id);
    expect(res.emailed).toBe(1);
    const after = await db.businessAccount.findUniqueOrThrow({ where: { id: acc.id } });
    expect(after.status).toBe("APPROVED");
    expect(after.approvedById).toBe(o.id);
    expect(after.approvedAt).not.toBeNull();
    const log = await db.auditLog.findFirstOrThrow({ where: { entityType: "BusinessAccount", entityId: acc.id, action: "partner.approve" } });
    expect(log.actorId).toBe(o.id);
    expect(log.before).toEqual({ status: "PENDING" });
    const mail = await db.outboundEmail.findFirstOrThrow({ where: { relatedType: "partner", relatedId: acc.id } });
    expect(mail.to).toBe(user.email);
    expect(mail.provider).toBe("dev-outbox");
    expect(mail.status).toBe("captured");
    expect(mail.subject).toMatch(/^\[DEMÓ\]/);
    // jóváhagyottat nem lehet közvetlenül elutasítani; felfüggesztéshez indoklás kell
    await expect(setPartnerStatus(acc.id, "REJECTED", o.id, "x")).rejects.toThrow(/Nem engedélyezett/);
    await expect(setPartnerStatus(acc.id, "SUSPENDED", o.id)).rejects.toThrow(/indoklás/);
  });

  it("árlista tételes ára megváltoztatja a partner hatályos árát (priceCart + resolveUnitPrice)", async () => {
    const o = await owner();
    const { acc, user } = await freshPartner("APPROVED");
    const sku = "MB-CNDL-ROSE-150";
    const v = await variantBySku(sku);
    const pl = await createPriceList({ name: `Teszt árlista ${uid()}`, description: null, defaultDiscountPct: 5, isDemo: true }, o.id);
    cleanups.push(() => db.businessAccount.update({ where: { id: acc.id }, data: { priceListId: null } }).then(() => db.priceList.delete({ where: { id: pl.id } })));
    await updatePartnerCommercial(acc.id, { priceListId: pl.id, paymentTermsDays: 15 }, o.id);

    const partner = await sessionUser(user.email);
    const cart1 = await cartWith([{ sku, qty: 1 }]);
    const p1 = await priceCart(cart1, partner);
    expect(p1.totals.lines[0].unitPriceNet).toBe(v.priceNet - Math.round(v.priceNet * 0.05));
    expect(p1.totals.lines[0].rule).toBe("pricelist_default");

    const fixed = v.priceNet - 4_000;
    const entry = await upsertPriceListEntry(pl.id, { sku, priceNet: fixed }, o.id);
    const cart2 = await cartWith([{ sku, qty: 1 }]);
    const p2 = await priceCart(cart2, partner);
    expect(p2.totals.lines[0].unitPriceNet).toBe(fixed);
    expect(p2.totals.lines[0].rule).toBe("pricelist_entry");

    // ugyanaz a domén-motorral, a partner árazási kontextusával
    const ctx = await pricingContextFor(partner);
    const r = resolveUnitPrice({ variantId: v.id, categoryId: "x", quantity: 1, listPriceNet: v.priceNet, vatRate: 27 }, ctx);
    expect(r.unitPriceNet).toBe(fixed);
    // admin előnézet ugyanezt mutatja
    const preview = await previewPrices(pl.id);
    expect(preview.find((x) => x.sku === sku)?.unitPriceNet).toBe(fixed);
    // listaár feletti fix ár elutasítva
    await expect(upsertPriceListEntry(pl.id, { sku, priceNet: v.priceNet + 1 }, o.id)).rejects.toThrow(/listaárnál/);

    await deletePriceListEntry(entry.id, o.id);
    const cart3 = await cartWith([{ sku, qty: 1 }]);
    expect((await priceCart(cart3, partner)).totals.lines[0].rule).toBe("pricelist_default");
    expect(await db.auditLog.count({ where: { entityType: "PriceList", entityId: pl.id } })).toBeGreaterThanOrEqual(3);
  });
});

describe("admin – kuponok", () => {
  it("létrehozás validálással, beváltási ellenőrzés a domén-motorral", async () => {
    const o = await owner();
    const code = `TESZT${uid().toUpperCase()}`;
    await expect(createCoupon({ code, type: "PERCENT", value: "150" }, o.id)).rejects.toThrow();
    await expect(createCoupon({ code: "a", type: "FIXED", value: "100" }, o.id)).rejects.toThrow();
    const c = await createCoupon({ code: code.toLowerCase(), type: "PERCENT", value: "10", minOrderNet: "20000", maxUses: "2", isActive: "on", campaign: "Teszt" }, o.id);
    expect(c.code).toBe(code);
    expect(c.maxUses).toBe(2);
    await expect(createCoupon({ code, type: "FIXED", value: "500" }, o.id)).rejects.toThrow(/már létezik/);
    expect(await db.auditLog.count({ where: { entityType: "Coupon", entityId: c.id, action: "coupon.create" } })).toBe(1);

    const v = await variantBySku("MB-CNDL-ROSE-150");
    const line = { variantId: v.id, categoryId: "c", quantity: 1, listPriceNet: 30_000, vatRate: 27 };
    const coupon = { ...c, categoryIds: c.categoryIds };
    const ok = calculateTotals({ lines: [line], ctx: { customerType: "B2C" }, coupon, shippingNet: 0 });
    expect(ok.coupon?.applied).toBe(true);
    expect(ok.discountNet).toBe(3_000);
    const low = calculateTotals({ lines: [{ ...line, listPriceNet: 10_000 }], ctx: { customerType: "B2C" }, coupon, shippingNet: 0 });
    expect(low.coupon?.applied).toBe(false);

    // kikapcsolás után nem érvényes; a statisztika listázható
    await updateCoupon(c.id, { code, type: "PERCENT", value: "10", minOrderNet: "20000", maxUses: "2", campaign: "Teszt" }, o.id);
    const off = await db.coupon.findUniqueOrThrow({ where: { id: c.id } });
    expect(off.isActive).toBe(false);
    expect(calculateTotals({ lines: [line], ctx: { customerType: "B2C" }, coupon: off, shippingNet: 0 }).coupon?.applied).toBe(false);
    const listed = (await listCoupons()).find((x) => x.id === c.id);
    expect(listed?.redemptions).toBe(0);
  });
});

describe("admin – integrációk", () => {
  it("LIVE mód szerveroldalon elutasítva, az állapot nem változik", async () => {
    const o = await owner();
    const cfg = await db.integrationConfig.findUniqueOrThrow({ where: { category_provider: { category: "payment", provider: "mock" } } });
    await expect(setIntegrationMode(cfg.id, "LIVE", o.id)).rejects.toThrow(LIVE_LOCKED_MESSAGE);
    expect((await db.integrationConfig.findUniqueOrThrow({ where: { id: cfg.id } })).mode).toBe("MOCK");
    expect(await db.auditLog.count({ where: { entityId: cfg.id, action: "integration.mode_refused" } })).toBeGreaterThanOrEqual(1);
    // külső szolgáltató sandboxa kulcs nélkül szintén elutasítva
    const barion = await db.integrationConfig.findUniqueOrThrow({ where: { category_provider: { category: "payment", provider: "barion" } } });
    const prev = process.env.BARION_POS_KEY;
    delete process.env.BARION_POS_KEY;
    await expect(setIntegrationMode(barion.id, "SANDBOX", o.id)).rejects.toThrow(/BARION_POS_KEY/);
    if (prev !== undefined) process.env.BARION_POS_KEY = prev;
  });
});

describe("admin – felhasználók", () => {
  it("utolsó OWNER nem inaktiválható és nem fokozható le; önmagát senki nem inaktiválja", async () => {
    const o = await owner();
    const admin = await db.user.findUniqueOrThrow({ where: { email: "admin@demo.webshop.test" } });
    expect(await db.user.count({ where: { staffRole: "OWNER", isActive: true } })).toBe(1);
    await expect(setStaffActive(o.id, false, admin.id)).rejects.toThrow(/utolsó aktív tulajdonos/);
    await expect(changeStaffRole(o.id, "ADMIN", admin.id)).rejects.toThrow(/utolsó aktív tulajdonos/);
    await expect(setStaffActive(o.id, false, o.id)).rejects.toThrow(/Saját fiókját/);
    expect((await db.user.findUniqueOrThrow({ where: { id: o.id } })).isActive).toBe(true);
  });

  it("munkatárs létrehozása ideiglenes jelszóval; inaktiváláskor a munkamenetek törlődnek", async () => {
    const o = await owner();
    const email = `munkatars-${uid()}@demo.webshop.test`;
    const created = await createStaffUser({ name: "Teszt Munkatárs", email, role: "SALES" }, o.id);
    expect(created.temporaryPassword.length).toBeGreaterThanOrEqual(12);
    const u = await db.user.findUniqueOrThrow({ where: { email } });
    expect(u.passwordHash).not.toContain(created.temporaryPassword);
    await db.session.create({ data: { userId: u.id, tokenHash: `t-${uid()}`, expiresAt: new Date(Date.now() + 86_400_000) } });
    const res = await setStaffActive(u.id, false, o.id);
    expect(res.sessionsKilled).toBe(1);
    expect(await db.session.count({ where: { userId: u.id } })).toBe(0);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).isActive).toBe(false);
  });
});

describe("admin – tartalom", () => {
  const base = { type: "GUIDE", title: "Teszt útmutató", body: "Termékgondozási útmutató ".repeat(40), isPublished: "" };

  it("igazolatlan kozmetikai állítás („allergiamentes”, „gyógyít”) blokkolja a mentést", async () => {
    const o = await owner();
    const slug = `teszt-${uid()}`;
    await expect(saveContent({ ...base, slug, body: `${base.body}\nEz a párna teljesen allergiamentes.` }, o.id)).rejects.toThrow(/blokkolva/);
    expect(await db.contentPage.count({ where: { slug } })).toBe(0);
    await expect(saveContent({ ...base, slug, seoDescription: "Gyógyítja a hátfájást" }, o.id)).rejects.toThrow(/gyógyhatás/);
  });

  it("vékony tartalomnál figyelmeztet, de ment", async () => {
    const o = await owner();
    const slug = `teszt-${uid()}`;
    const r = await saveContent({ ...base, slug, body: "Rövid szöveg." }, o.id);
    cleanups.push(() => db.contentPage.delete({ where: { id: r.page.id } }));
    expect(r.warnings.join(" ")).toMatch(/Vékony tartalom/);
    expect(r.page.isPublished).toBe(false);
  });
});

describe("admin – visszáru és számla", () => {
  it("RMA számmal rögzít, RECEIVED + RETURN visszavételezi a készletet", async () => {
    const o = await owner();
    const order = await db.order.findUniqueOrThrow({ where: { number: "WEB-2026-00002" }, include: { items: true } });
    const item = order.items[0];
    const before = await stockOf(item.variantId);
    const r = await createReturn({ orderNumber: order.number, type: "RETURN", reason: "Teszt elállás", items: [{ orderItemId: item.id, quantity: 1 }] }, o.id);
    expect(r.number).toMatch(/^RMA-\d{4}-\d{5}$/);
    await expect(changeReturnStatus(r.id, "RECEIVED", o.id)).rejects.toThrow(/Nem engedélyezett/);
    await changeReturnStatus(r.id, "APPROVED", o.id);
    await changeReturnStatus(r.id, "RECEIVED", o.id, { stockAction: "RETURN" });
    const after = await stockOf(item.variantId);
    expect(after.onHand).toBe(before.onHand + 1);
    const mv = await db.stockMovement.findFirstOrThrow({ where: { reference: `RMA:${r.number}` } });
    expect(mv.type).toBe("RETURN");
    await expect(changeReturnStatus(r.id, "RESOLVED", o.id)).rejects.toThrow(/megoldás/);
    await changeReturnStatus(r.id, "RESOLVED", o.id, { resolution: "Visszatérítés jóváírva (TESZT)" });
    cleanups.push(async () => {
      await db.$transaction(async (tx) => {
        const { moveStock } = await import("@/server/services/inventory");
        await moveStock(tx, { variantId: item.variantId, qty: -1, type: "ADJUSTMENT", reference: "TEST:cleanup" });
      });
    });
  });

  it("mock számla csak fizetett, számla nélküli rendelésnél", async () => {
    const o = await owner();
    const paid = await db.order.findUniqueOrThrow({ where: { number: "WEB-2026-00005" }, include: { invoices: true } });
    if (paid.invoices.length === 0) {
      const inv = await issueMockInvoice(paid.id, o.id);
      expect(inv.number).toMatch(/^TESZT-/);
      expect(inv.isTest).toBe(true);
    }
    await expect(issueMockInvoice(paid.id, o.id)).rejects.toThrow(/számla nélküli/);
    const unpaid = await db.order.findUniqueOrThrow({ where: { number: "WEB-2026-00003" } });
    await expect(issueMockInvoice(unpaid.id, o.id)).rejects.toThrow();
  });
});
