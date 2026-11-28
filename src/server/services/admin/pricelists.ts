import "server-only";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { resolveUnitPrice, type PriceListInput, type PriceRule } from "@/domain/pricing/pricing";
import { requiredNumber } from "./util";
import { audit } from "../../audit";
import { db } from "../../db";
import { NotFoundError, UserError } from "../../errors";

export const priceListSchema = z.object({
  name: z.string().trim().min(2, "Adjon nevet az árlistának.").max(120),
  description: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(500).nullable().optional()),
  defaultDiscountPct: requiredNumber(0, 60),
  isDemo: z.preprocess((v) => v === true || v === "on", z.boolean()),
});
export type PriceListDraft = z.infer<typeof priceListSchema>;

export async function listPriceLists() {
  return db.priceList.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { entries: true, accounts: true } } } });
}

export async function getPriceList(id: string) {
  const pl = await db.priceList.findUnique({
    where: { id },
    include: {
      entries: { include: { variant: { select: { id: true, sku: true, name: true, priceNet: true, product: { select: { name: true } } } } }, orderBy: { variant: { sku: "asc" } } },
      accounts: { select: { id: true, companyName: true, status: true } },
    },
  });
  if (!pl) throw new NotFoundError("Az árlista nem található.");
  return pl;
}

export async function createPriceList(input: PriceListDraft, actorId: string) {
  const pl = await db.priceList.create({ data: { name: input.name, description: input.description ?? null, defaultDiscountPct: input.defaultDiscountPct, isDemo: input.isDemo } });
  await audit({ actorId, action: "pricelist.create", entityType: "PriceList", entityId: pl.id, after: input });
  return pl;
}

export async function updatePriceList(id: string, input: PriceListDraft, actorId: string) {
  const before = await db.priceList.findUnique({ where: { id } });
  if (!before) throw new NotFoundError();
  await db.priceList.update({ where: { id }, data: { name: input.name, description: input.description ?? null, defaultDiscountPct: input.defaultDiscountPct, isDemo: input.isDemo } });
  await audit({ actorId, action: "pricelist.update", entityType: "PriceList", entityId: id, before: { name: before.name, description: before.description, defaultDiscountPct: before.defaultDiscountPct, isDemo: before.isDemo }, after: input });
}

export async function deletePriceList(id: string, actorId: string) {
  const pl = await db.priceList.findUnique({ where: { id }, include: { _count: { select: { accounts: true } } } });
  if (!pl) throw new NotFoundError();
  if (pl._count.accounts > 0) throw new UserError("Az árlista partnerhez van rendelve – előbb rendeljen hozzájuk másik árlistát.");
  await db.priceList.delete({ where: { id } });
  await audit({ actorId, action: "pricelist.delete", entityType: "PriceList", entityId: id, before: { name: pl.name } });
}

/** Kategóriánkénti kedvezmények ({ categoryId: % }) – üres / 0 érték törli a kategóriát. */
export async function setCategoryDiscounts(id: string, discounts: Record<string, number>, actorId: string) {
  const pl = await db.priceList.findUnique({ where: { id } });
  if (!pl) throw new NotFoundError();
  const cats = await db.category.findMany({ select: { id: true } });
  const valid = new Set(cats.map((c) => c.id));
  const clean: Record<string, number> = {};
  for (const [k, v] of Object.entries(discounts)) {
    if (!valid.has(k)) continue;
    if (!Number.isFinite(v) || v < 0 || v > 60) throw new UserError("A kategória-kedvezmény 0–60 % lehet.");
    if (v > 0) clean[k] = Math.round(v * 10) / 10;
  }
  await db.priceList.update({ where: { id }, data: { categoryDiscounts: Object.keys(clean).length ? clean : Prisma.DbNull } });
  await audit({ actorId, action: "pricelist.category_discounts", entityType: "PriceList", entityId: id, before: { categoryDiscounts: pl.categoryDiscounts }, after: { categoryDiscounts: clean } });
}

/** Tételes (variánsonkénti) fix nettó ár – létező bejegyzést felülír. */
export async function upsertPriceListEntry(priceListId: string, input: { sku: string; priceNet: number }, actorId: string) {
  if (!Number.isInteger(input.priceNet) || input.priceNet < 1) throw new UserError("A fix ár pozitív egész forint legyen.");
  const pl = await db.priceList.findUnique({ where: { id: priceListId } });
  if (!pl) throw new NotFoundError();
  const variant = await db.productVariant.findUnique({ where: { sku: input.sku.trim().toUpperCase() } });
  if (!variant) throw new UserError("Nincs ilyen cikkszámú változat.");
  if (input.priceNet > variant.priceNet) throw new UserError(`A partneri ár nem lehet magasabb a listaárnál (${variant.priceNet.toLocaleString("hu-HU")} Ft).`);
  const before = await db.priceListEntry.findUnique({ where: { priceListId_variantId: { priceListId, variantId: variant.id } } });
  const e = await db.priceListEntry.upsert({
    where: { priceListId_variantId: { priceListId, variantId: variant.id } },
    create: { priceListId, variantId: variant.id, priceNet: input.priceNet },
    update: { priceNet: input.priceNet },
  });
  await audit({ actorId, action: "pricelist.entry", entityType: "PriceList", entityId: priceListId, before: before ? { sku: variant.sku, priceNet: before.priceNet } : null, after: { sku: variant.sku, priceNet: input.priceNet } });
  return e;
}

export async function deletePriceListEntry(entryId: string, actorId: string) {
  const e = await db.priceListEntry.findUnique({ where: { id: entryId }, include: { variant: { select: { sku: true } } } });
  if (!e) throw new NotFoundError();
  await db.priceListEntry.delete({ where: { id: entryId } });
  await audit({ actorId, action: "pricelist.entry_delete", entityType: "PriceList", entityId: e.priceListId, before: { sku: e.variant.sku, priceNet: e.priceNet } });
  return e.priceListId;
}

export function toPriceListInput(pl: { defaultDiscountPct: number; categoryDiscounts: unknown; entries: Array<{ variantId: string; priceNet: number }> }): PriceListInput {
  return {
    defaultDiscountPct: pl.defaultDiscountPct,
    categoryDiscounts: (pl.categoryDiscounts as Record<string, number> | null) ?? null,
    entries: Object.fromEntries(pl.entries.map((e) => [e.variantId, e.priceNet])),
  };
}

export const RULE_LABEL: Record<PriceRule, string> = {
  list: "Listaár",
  pricelist_entry: "Tételes fix ár",
  pricelist_category: "Kategória-kedvezmény",
  pricelist_default: "Alap kedvezmény",
  volume: "Mennyiségi lépcső",
};

/** Hatályos partneri árak előnézete a domén `resolveUnitPrice` motorjával (aktív termékek). */
export async function previewPrices(priceListId: string, quantity = 1) {
  const pl = await db.priceList.findUnique({ where: { id: priceListId }, include: { entries: true } });
  if (!pl) throw new NotFoundError();
  const ctx = { customerType: "B2B" as const, priceList: toPriceListInput(pl) };
  const variants = await db.productVariant.findMany({
    where: { product: { status: "ACTIVE" } },
    orderBy: [{ product: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    include: { volumeTiers: true, product: { select: { name: true, categoryId: true, vatRate: true, category: { select: { name: true } } } } },
  });
  const qty = Math.max(1, Math.min(500, Math.floor(quantity)));
  return variants.map((v) => {
    const r = resolveUnitPrice(
      { variantId: v.id, categoryId: v.product.categoryId, quantity: qty, listPriceNet: v.priceNet, vatRate: v.product.vatRate, volumeTiers: v.volumeTiers.map((t) => ({ minQty: t.minQty, discountPct: t.discountPct, audience: t.audience === "B2B" ? "B2B" : "ALL" })) },
      ctx,
    );
    return { variantId: v.id, sku: v.sku, name: `${v.product.name} – ${v.name}`, category: v.product.category.name, isDemo: v.isDemo, listPriceNet: v.priceNet, unitPriceNet: r.unitPriceNet, discountPct: r.discountPct, rule: r.rule };
  });
}

/** Kategóriák és aktív változatok az árlista-szerkesztőhöz. */
export async function priceListEditorOptions() {
  const [categories, variants] = await Promise.all([
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, isActive: true } }),
    db.productVariant.findMany({ where: { product: { status: "ACTIVE" } }, orderBy: { sku: "asc" }, select: { sku: true, name: true, priceNet: true, product: { select: { name: true } } } }),
  ]);
  return { categories, variants };
}
