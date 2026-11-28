import { describe, expect, it, beforeAll } from "vitest";

import { db } from "@/server/db";
import { ForbiddenError } from "@/domain/auth/permissions";
import { reserve, stockOf } from "@/server/services/inventory";
import { adjustStock } from "@/server/services/admin/stock";
import { saveVariant, updateProduct, setProductAttributes, createProduct } from "@/server/services/admin/products";
import { getDashboard } from "@/server/services/admin/dashboard";
import { variantBySku } from "./helpers";

const staffId = async (email: string) => (await db.user.findUniqueOrThrow({ where: { email } })).id;

let owner: string, sales: string, warehouse: string, content: string;

beforeAll(async () => {
  owner = await staffId("tulajdonos@demo.webshop.test");
  sales = await staffId("ertekesites@demo.webshop.test");
  warehouse = await staffId("raktar@demo.webshop.test");
  content = await staffId("tartalom@demo.webshop.test");
});

describe("készlet – kézi mozgások", () => {
  it("korrekció nem viheti a készletet a foglalás alá; indoklás kötelező; jogosultság", async () => {
    const v = await variantBySku("MB-MUG-004");
    await db.$transaction((tx) => reserve(tx, v.id, 5, "TEST:reservation"));
    const s = await stockOf(v.id);
    expect(s.reserved).toBeGreaterThanOrEqual(5);
    await expect(adjustStock(owner, { variantId: v.id, type: "ADJUSTMENT", qty: -(s.onHand - s.reserved + 1), reason: "leltár" })).rejects.toThrow(/foglalások alá/);
    await expect(adjustStock(owner, { variantId: v.id, type: "SCRAP", qty: s.onHand, reason: "sérült" })).rejects.toThrow(/foglalások alá/);
    await expect(adjustStock(owner, { variantId: v.id, type: "ADJUSTMENT", qty: -1, reason: "" })).rejects.toThrow(/indoklás/i);
    // a foglalásig még csökkenthető – a raktáros is jogosult
    await adjustStock(warehouse, { variantId: v.id, type: "SCRAP", qty: 1, reason: "eltört üveg" });
    const after = await stockOf(v.id);
    expect(after.onHand).toBe(s.onHand - 1);
    const mv = await db.stockMovement.findFirstOrThrow({ where: { variantId: v.id, type: "SCRAP" }, orderBy: { createdAt: "desc" } });
    expect(mv.quantity).toBe(-1);
    expect(mv.note).toBe("eltört üveg");
    // értékesítő nem módosíthat készletet
    await expect(adjustStock(sales, { variantId: v.id, type: "RETURN", qty: 1, reason: "visszáru" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("termékek – marketingszöveg és árak", () => {
  it("a kozmetikai marketingszűrő blokkolja az igazolatlan állítást (leírás, jellemzők, új termék)", async () => {
    const mug = await db.product.findUniqueOrThrow({ where: { sku: "MB-MUG" } });
    await expect(updateProduct(owner, mug.id, { description: "Allergiamentes anyag, érzékeny bőrre is." })).rejects.toThrow(/Leírás/);
    await expect(updateProduct(owner, mug.id, { shortDescription: "Klinikailag igazolt tartósság" })).rejects.toThrow(/Rövid leírás/);
    await expect(setProductAttributes(owner, mug.id, [{ key: "Tulajdonság", value: "vegán" }])).rejects.toThrow(/Jellemzők/);
    await expect(createProduct(owner, { name: "Gyógyító hatású párna", slug: "x-teszt-parna", sku: "MB-X-PARNA", status: "DRAFT", categoryId: mug.categoryId })).rejects.toThrow(/Igazolatlan/);
    const unchanged = await db.product.findUniqueOrThrow({ where: { id: mug.id } });
    expect(unchanged.description).toBe(mug.description);
    const ok = await updateProduct(owner, mug.id, { shortDescription: "Mázas kerámia bögre 8 színben, 3 dl-es." });
    expect(ok?.shortDescription).toContain("3 dl");
    expect(await db.auditLog.count({ where: { entityType: "Product", entityId: mug.id, action: "product.update" } })).toBe(1);
  });

  it("árváltozás pricing:write jogot igényel", async () => {
    const v = await db.productVariant.findUniqueOrThrow({ where: { sku: "MB-STICK-HOLO" } });
    const base = { sku: v.sku, name: v.name, colorHex: v.colorHex, priceNet: v.priceNet, compareAtNet: v.compareAtNet, isAvailable: v.isAvailable, leadTimeDays: v.leadTimeDays, gtin: v.gtin, isDemo: v.isDemo, sortOrder: v.sortOrder };
    await expect(saveVariant(content, v.productId, v.id, { ...base, priceNet: v.priceNet + 100 })).rejects.toBeInstanceOf(ForbiddenError);
    await saveVariant(content, v.productId, v.id, { ...base, leadTimeDays: 10 });
    const updated = await saveVariant(owner, v.productId, v.id, { ...base, leadTimeDays: 10, priceNet: v.priceNet + 100 });
    expect(updated?.priceNet).toBe(v.priceNet + 100);
    const log = await db.auditLog.findFirstOrThrow({ where: { entityId: v.id, action: "variant.update_price" } });
    expect((log.before as { priceNet: number }).priceNet).toBe(v.priceNet);
    // áthúzott ár csak a valós árnál magasabb lehet
    await expect(saveVariant(owner, v.productId, v.id, { ...base, priceNet: 2000, compareAtNet: 1500 })).rejects.toThrow(/áthúzott/i);
  });
});

describe("vezetői dashboard", () => {
  it("aggregátumok: árbevétel, tölcsér, fedezet, alacsony készlet", async () => {
    const d = await getDashboard(null);
    expect(d.revenue.orders).toBeGreaterThan(0);
    expect(d.revenue.gross).toBeGreaterThan(d.revenue.net);
    expect(d.shopFunnel[0].count).toBeGreaterThan(d.shopFunnel[3].count);
    expect(d.margin.marginNet).not.toBeNull();
    expect(d.lowStock.some((l) => l.sku === "MB-MUG-005" || l.sku === "MB-LAMP-PNK")).toBe(true);
    expect(d.dataFlags.allSynthetic).toBe(true);
    expect(d.partners.length).toBeGreaterThan(0);
  });
});
