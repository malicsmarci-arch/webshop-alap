import "server-only";
import { Prisma, type DocumentKind, type ProductStatus, type SellUnit } from "@prisma/client";
import { normalizeAttributes } from "@/domain/catalog/admin-rules";
import { findUnverifiedMarketingClaims } from "@/domain/catalog/claims";
import { db } from "../../db";
import { audit } from "../../audit";
import { NotFoundError, UserError } from "../../errors";
import { assertStaffPerm, snap } from "./ops-guard";

/* ------------------------------------------------------------------ lekérdezések */

export interface AdminProductFilter {
  q?: string;
  categoryId?: string;
  status?: string;
}

export async function listAdminProducts(f: AdminProductFilter = {}) {
  const where: Prisma.ProductWhereInput = {};
  if (f.categoryId) where.categoryId = f.categoryId;
  if (f.status) where.status = f.status as ProductStatus;
  if (f.q) {
    const q = f.q.trim().slice(0, 80);
    where.OR = [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }, { variants: { some: { sku: { contains: q, mode: "insensitive" } } } }];
  }
  return db.product.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true, name: true, sku: true, slug: true, brand: true, status: true, isDemo: true, updatedAt: true,
      category: { select: { name: true } },
      variants: { select: { id: true, priceNet: true, isAvailable: true, inventory: { select: { onHand: true, reserved: true } } } },
    },
  });
}

export async function getAdminProduct(id: string) {
  return db.product.findUnique({
    where: { id },
    include: {
      category: true,
      variants: { orderBy: { sortOrder: "asc" }, include: { volumeTiers: { orderBy: [{ audience: "asc" }, { minQty: "asc" }] }, inventory: true, _count: { select: { orderItems: true } } } },
      documents: { orderBy: [{ kind: "asc" }, { createdAt: "asc" }] },
      accessoryLinks: { include: { accessory: { select: { id: true, name: true, sku: true } } } },
      images: { orderBy: { sortOrder: "asc" } },
    },
  });
}

export type AdminProduct = NonNullable<Awaited<ReturnType<typeof getAdminProduct>>>;

export async function productFormOptions() {
  const [categories, accessories] = await Promise.all([
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.product.findMany({ where: { status: { not: "ARCHIVED" } }, orderBy: { name: "asc" }, select: { id: true, name: true, sku: true } }),
  ]);
  return { categories, accessories };
}

/* ------------------------------------------------------------------ segédek */

/**
 * Marketingállítás-szűrő a termékszövegekre (pl. „allergiamentes”, „gyógyít”):
 * igazolás nélkül nem menthető. Mezőnként jelzi, hol van a találat.
 */
function assertNoRiskyClaims(fields: Record<string, unknown>) {
  const LABEL: Record<string, string> = { name: "Név", shortDescription: "Rövid leírás", description: "Leírás", seoTitle: "SEO cím", seoDescription: "SEO leírás", attributes: "Jellemzők" };
  const problems: string[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v === null || v === undefined) continue;
    const text = typeof v === "string" ? v : JSON.stringify(v);
    const hits = findUnverifiedMarketingClaims(text);
    if (hits.length) problems.push(`${LABEL[k] ?? k}: ${hits.join("; ")}`);
  }
  if (problems.length) throw new UserError(`Igazolatlan marketingállítás – ${problems.join(" · ")}`);
}

function uniqueViolation(e: unknown, message: string): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new UserError(message);
  throw e;
}

/* ------------------------------------------------------------------ termék */

export interface ProductInput {
  name: string;
  slug: string;
  sku: string;
  status: ProductStatus;
  categoryId: string;
  brand?: string | null;
  shortDescription?: string | null;
  description?: string | null;
  sellUnit?: SellUnit;
  unitsPerPack?: number;
  vatRate?: number;
  isDemo?: boolean;
  sortOrder?: number;
}

export interface ProductShippingInput {
  weightGrams: number | null;
  fragile: boolean;
}

export interface ProductSeoInput {
  seoTitle: string | null;
  seoDescription: string | null;
}

export type ProductPatch = Partial<ProductInput & ProductShippingInput & ProductSeoInput>;

export async function createProduct(actorId: string, data: ProductInput) {
  await assertStaffPerm(actorId, "products:write");
  assertNoRiskyClaims({ name: data.name, shortDescription: data.shortDescription, description: data.description });
  try {
    return await db.$transaction(async (tx) => {
      const p = await tx.product.create({ data: { ...data, brand: data.brand || null } });
      await audit({ actorId, action: "product.create", entityType: "Product", entityId: p.id, after: snap(p) }, tx);
      return p;
    });
  } catch (e) {
    uniqueViolation(e, "Ilyen cikkszámú vagy URL-azonosítójú termék már létezik.");
  }
}

export async function updateProduct(actorId: string, id: string, patch: ProductPatch) {
  await assertStaffPerm(actorId, "products:write");
  const before = await db.product.findUnique({ where: { id } });
  if (!before) throw new NotFoundError("A termék nem található.");
  assertNoRiskyClaims({ name: patch.name, shortDescription: patch.shortDescription, description: patch.description, seoTitle: patch.seoTitle, seoDescription: patch.seoDescription });
  try {
    return await db.$transaction(async (tx) => {
      const after = await tx.product.update({ where: { id }, data: { ...patch, brand: patch.brand === undefined ? undefined : patch.brand || null } });
      const changed = Object.fromEntries(Object.keys(patch).map((k) => [k, (before as Record<string, unknown>)[k]]));
      await audit({ actorId, action: "product.update", entityType: "Product", entityId: id, before: snap(changed), after: snap(patch) }, tx);
      return after;
    });
  } catch (e) {
    uniqueViolation(e, "Ilyen cikkszámú vagy URL-azonosítójú termék már létezik.");
  }
}

export async function setProductAttributes(actorId: string, id: string, rows: Array<{ key: string; value: string }>) {
  await assertStaffPerm(actorId, "products:write");
  const before = await db.product.findUnique({ where: { id }, select: { attributes: true } });
  if (!before) throw new NotFoundError("A termék nem található.");
  let attributes: Record<string, unknown>;
  try {
    attributes = normalizeAttributes(rows);
  } catch (e) {
    throw new UserError((e as Error).message);
  }
  assertNoRiskyClaims({ attributes });
  await db.$transaction(async (tx) => {
    await tx.product.update({ where: { id }, data: { attributes: attributes as Prisma.InputJsonValue } });
    await audit({ actorId, action: "product.attributes", entityType: "Product", entityId: id, before: snap(before.attributes), after: attributes }, tx);
  });
}

/* ------------------------------------------------------------------ változatok */

export interface VariantInput {
  sku: string;
  name: string;
  colorHex: string | null;
  priceNet: number;
  compareAtNet: number | null;
  isAvailable: boolean;
  leadTimeDays: number | null;
  gtin: string | null;
  isDemo: boolean;
  sortOrder: number;
}

export async function saveVariant(actorId: string, productId: string, variantId: string | null, data: VariantInput) {
  const actor = await assertStaffPerm(actorId, "products:write");
  if (data.compareAtNet !== null && data.compareAtNet <= data.priceNet) throw new UserError("Az áthúzott ár csak a valós eladási árnál magasabb lehet (valós akció esetén).");
  const before = variantId ? await db.productVariant.findFirst({ where: { id: variantId, productId } }) : null;
  if (variantId && !before) throw new NotFoundError("A változat nem található.");
  const priceChanged = !before || before.priceNet !== data.priceNet || before.compareAtNet !== data.compareAtNet;
  if (priceChanged) await assertStaffPerm(actor.id, "pricing:write");
  try {
    return await db.$transaction(async (tx) => {
      const v = before
        ? await tx.productVariant.update({ where: { id: before.id }, data })
        : await tx.productVariant.create({ data: { ...data, productId } });
      if (!before) {
        const loc = await tx.stockLocation.findFirst({ where: { isDefault: true } });
        if (loc) await tx.inventoryItem.upsert({ where: { variantId_locationId: { variantId: v.id, locationId: loc.id } }, create: { variantId: v.id, locationId: loc.id }, update: {} });
      }
      await audit({ actorId, action: before ? (priceChanged ? "variant.update_price" : "variant.update") : "variant.create", entityType: "ProductVariant", entityId: v.id, before: snap(before), after: snap(v) }, tx);
      return v;
    });
  } catch (e) {
    uniqueViolation(e, "Ez a változat-cikkszám már foglalt.");
  }
}

export async function deleteVariant(actorId: string, variantId: string) {
  await assertStaffPerm(actorId, "products:write");
  const v = await db.productVariant.findUnique({ where: { id: variantId }, include: { _count: { select: { orderItems: true } } } });
  if (!v) throw new NotFoundError("A változat nem található.");
  if (v._count.orderItems) throw new UserError("A változathoz rendelés tartozik, ezért nem törölhető – jelölje inkább „nem elérhető”-nek.");
  await db.$transaction(async (tx) => {
    await tx.productVariant.delete({ where: { id: variantId } });
    await audit({ actorId, action: "variant.delete", entityType: "ProductVariant", entityId: variantId, before: snap(v) }, tx);
  });
}

export async function addVolumeTier(actorId: string, variantId: string, data: { minQty: number; discountPct: number; audience: "ALL" | "B2B" }) {
  await assertStaffPerm(actorId, "pricing:write");
  if (data.minQty < 2) throw new UserError("A mennyiségi kedvezmény legalább 2 db-tól értelmezhető.");
  if (data.discountPct <= 0 || data.discountPct >= 60) throw new UserError("A kedvezmény 0 és 60 % között lehet.");
  try {
    await db.$transaction(async (tx) => {
      const t = await tx.volumeTier.create({ data: { ...data, variantId } });
      await audit({ actorId, action: "pricing.tier_create", entityType: "VolumeTier", entityId: t.id, after: snap(t) }, tx);
    });
  } catch (e) {
    uniqueViolation(e, "Ehhez a mennyiséghez és célcsoporthoz már van lépcső.");
  }
}

export async function deleteVolumeTier(actorId: string, tierId: string) {
  await assertStaffPerm(actorId, "pricing:write");
  const t = await db.volumeTier.findUnique({ where: { id: tierId } });
  if (!t) throw new NotFoundError();
  await db.$transaction(async (tx) => {
    await tx.volumeTier.delete({ where: { id: tierId } });
    await audit({ actorId, action: "pricing.tier_delete", entityType: "VolumeTier", entityId: tierId, before: snap(t) }, tx);
  });
}

/* ------------------------------------------------------------------ kiegészítők, dokumentumok */

export const ACCESSORY_ROLES = { related: "Kapcsolódó termék", tool: "Szükséges eszköz", refill: "Utántöltő", other: "Egyéb" } as const;

export async function addAccessoryLink(actorId: string, productId: string, accessoryId: string, role: keyof typeof ACCESSORY_ROLES) {
  await assertStaffPerm(actorId, "products:write");
  if (productId === accessoryId) throw new UserError("A termék önmagának nem lehet kiegészítője.");
  try {
    await db.$transaction(async (tx) => {
      const l = await tx.productAccessory.create({ data: { productId, accessoryId, role } });
      await audit({ actorId, action: "product.accessory_link", entityType: "Product", entityId: productId, after: snap(l) }, tx);
    });
  } catch (e) {
    uniqueViolation(e, "Ez a kiegészítő ebben a szerepben már hozzá van rendelve.");
  }
}

export async function removeAccessoryLink(actorId: string, linkId: string) {
  await assertStaffPerm(actorId, "products:write");
  const l = await db.productAccessory.findUnique({ where: { id: linkId } });
  if (!l) throw new NotFoundError();
  await db.$transaction(async (tx) => {
    await tx.productAccessory.delete({ where: { id: linkId } });
    await audit({ actorId, action: "product.accessory_unlink", entityType: "Product", entityId: l.productId, before: snap(l) }, tx);
  });
}

export async function addDocument(actorId: string, productId: string, data: { kind: DocumentKind; title: string; url: string | null; issuer: string | null; issuedAt: Date | null; isPublic: boolean }) {
  await assertStaffPerm(actorId, "products:write");
  if (data.url && !/^(\/|https:\/\/)/.test(data.url)) throw new UserError("A hivatkozás belső útvonal (/…) vagy https:// cím lehet.");
  return db.$transaction(async (tx) => {
    const d = await tx.productDocument.create({ data: { ...data, productId } });
    await audit({ actorId, action: "product.document_add", entityType: "ProductDocument", entityId: d.id, after: snap(d) }, tx);
    return d;
  });
}

export async function deleteDocument(actorId: string, documentId: string) {
  await assertStaffPerm(actorId, "products:write");
  const d = await db.productDocument.findUnique({ where: { id: documentId } });
  if (!d) throw new NotFoundError();
  await db.$transaction(async (tx) => {
    await tx.productDocument.delete({ where: { id: documentId } });
    await audit({ actorId, action: "product.document_delete", entityType: "ProductDocument", entityId: documentId, before: snap(d) }, tx);
  });
}

/* ------------------------------------------------------------------ képek */

/** Termékfotó feltöltése: a fájl a tárolóba kerül (WebP), a termékhez nyilvános képként kapcsolódik. */
export async function addProductImage(actorId: string, productId: string, file: File, alt: string) {
  await assertStaffPerm(actorId, "products:write");
  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true, name: true, _count: { select: { images: true } } } });
  if (!product) throw new NotFoundError("A termék nem található.");
  if (product._count.images >= 20) throw new UserError("Egy termékhez legfeljebb 20 kép tölthető fel.");
  const { saveImage } = await import("../../uploads");
  const up = await saveImage(file, "PRODUCT_IMAGE", { userId: actorId });
  return db.$transaction(async (tx) => {
    const img = await tx.productImage.create({ data: { productId, src: `/api/uploads/${up.id}`, alt: alt.trim() || product.name, isIllustration: false, sortOrder: product._count.images } });
    await audit({ actorId, action: "product.image_add", entityType: "Product", entityId: productId, after: snap(img) }, tx);
    return img;
  });
}

export async function updateProductImage(actorId: string, imageId: string, data: { alt: string; sortOrder: number }) {
  await assertStaffPerm(actorId, "products:write");
  const before = await db.productImage.findUnique({ where: { id: imageId } });
  if (!before) throw new NotFoundError("A kép nem található.");
  await db.$transaction(async (tx) => {
    const after = await tx.productImage.update({ where: { id: imageId }, data: { alt: data.alt.trim() || before.alt, sortOrder: data.sortOrder } });
    await audit({ actorId, action: "product.image_update", entityType: "Product", entityId: before.productId, before: snap(before), after: snap(after) }, tx);
  });
}

/** Kép leválasztása a termékről. A tárolt fájl megmarad (máshol is hivatkozhatnak rá); takarítása külön feladat. */
export async function deleteProductImage(actorId: string, imageId: string) {
  await assertStaffPerm(actorId, "products:write");
  const img = await db.productImage.findUnique({ where: { id: imageId } });
  if (!img) throw new NotFoundError("A kép nem található.");
  await db.$transaction(async (tx) => {
    await tx.productImage.delete({ where: { id: imageId } });
    await audit({ actorId, action: "product.image_delete", entityType: "Product", entityId: img.productId, before: snap(img) }, tx);
  });
  return img.productId;
}
