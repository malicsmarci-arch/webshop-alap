import "server-only";
import { SELLABLE_INVENTORY } from "./inventory";
import { Prisma } from "@prisma/client";
import { db } from "../db";

export const productInclude = {
  category: true,
  variants: { include: { inventory: SELLABLE_INVENTORY, volumeTiers: true }, orderBy: { sortOrder: "asc" } },
  images: { orderBy: { sortOrder: "asc" } },
} satisfies Prisma.ProductInclude;

export type ProductWithVariants = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export interface ProductFilter {
  category?: string;
  brand?: string;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: "featured" | "price_asc" | "price_desc" | "name";
}

export function availableStock(v: { inventory: Array<{ onHand: number; reserved: number }> }): number {
  return v.inventory.reduce((s, i) => s + Math.max(0, i.onHand - i.reserved), 0);
}

export function minPriceNet(p: { variants: Array<{ priceNet: number }> }): number {
  return p.variants.length ? Math.min(...p.variants.map((v) => v.priceNet)) : 0;
}

/** Variáns-szintű feltételek (ár) – EGY variánsnak kell mindet teljesítenie. */
export function variantFilter(f: Pick<ProductFilter, "minPrice" | "maxPrice">): Prisma.ProductVariantWhereInput | null {
  if (f.minPrice === undefined && f.maxPrice === undefined) return null;
  return { priceNet: { gte: f.minPrice ?? undefined, lte: f.maxPrice ?? undefined } };
}

export const CATALOG_PAGE_SIZE = 24;
export const CATALOG_MAX_PAGE_SIZE = 100;

export interface ProductPage {
  items: ProductWithVariants[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

/** A variáns-feltételek SQL-alakja – ugyanaz a szabály, mint a `variantFilter` (Prisma) függvényé. */
function variantFilterSql(f: Pick<ProductFilter, "minPrice" | "maxPrice">): Prisma.Sql[] {
  const c: Prisma.Sql[] = [];
  if (f.minPrice !== undefined) c.push(Prisma.sql`v."priceNet" >= ${f.minPrice}`);
  if (f.maxPrice !== undefined) c.push(Prisma.sql`v."priceNet" <= ${f.maxPrice}`);
  return c;
}

/** Magyar ábécérend (ICU), ha az adatbázis ismeri; különben az alapértelmezett rendezés. */
let collation: Promise<string> | null = null;
function nameCollation(): Promise<string> {
  collation ??= db
    .$queryRaw<Array<{ ok: boolean }>>`SELECT EXISTS (SELECT 1 FROM pg_collation WHERE collname = 'hu-x-icu') AS "ok"`
    .then((r) => (r[0]?.ok ? `"hu-x-icu"` : `"default"`))
    .catch(() => `"default"`);
  return collation;
}

/**
 * Katalógus lapozással: a szűrés, a készlet-feltétel, a rendezés és a lapozás az adatbázisban
 * történik, majd csak az adott lap termékei töltődnek be a variánsaikkal.
 * - a variáns-feltételek (ár) EGY variánsra vonatkoznak, és a kártya ára és készlete a
 *   feltételnek megfelelő variánsokból jön;
 * - „raktáron”: legalább egy megfelelő variáns értékesíthető (alapértelmezett raktárhelyi) készlete > 0;
 * - ár szerinti rendezés a megfelelő variánsok legkisebb nettó ára szerint; név szerint magyar ábécérendben.
 */
export async function searchProducts(f: ProductFilter = {}, opts: { page?: number; pageSize?: number } = {}): Promise<ProductPage> {
  const pageSize = Math.min(Math.max(1, Math.floor(opts.pageSize ?? CATALOG_PAGE_SIZE)), CATALOG_MAX_PAGE_SIZE);
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const where: Prisma.Sql[] = [Prisma.sql`p."status" = 'ACTIVE'`, ...variantFilterSql(f)];
  if (f.category) where.push(Prisma.sql`c."slug" = ${f.category}`);
  if (f.brand) where.push(Prisma.sql`p."brand" = ${f.brand}`);
  if (f.q) {
    const like = `%${f.q.trim().slice(0, 80).replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where.push(Prisma.sql`(p."name" ILIKE ${like} OR p."shortDescription" ILIKE ${like} OR p."sku" ILIKE ${like}
      OR p."brand" ILIKE ${like}
      OR EXISTS (SELECT 1 FROM "ProductVariant" qv WHERE qv."productId" = p."id" AND (qv."name" ILIKE ${like} OR qv."sku" ILIKE ${like})))`);
  }
  const variantJoin = variantFilterSql(f).length || f.inStock ? Prisma.sql`JOIN` : Prisma.sql`LEFT JOIN`;
  const having = f.inStock
    ? Prisma.sql`HAVING bool_or(EXISTS (SELECT 1 FROM "InventoryItem" i JOIN "StockLocation" l ON l."id" = i."locationId" WHERE i."variantId" = v."id" AND l."isDefault" AND i."onHand" > i."reserved"))`
    : Prisma.empty;
  const matching = Prisma.sql`
    SELECT p."id", MIN(v."priceNet") AS "minPrice", p."sortOrder", p."name"
    FROM "Product" p
    JOIN "Category" c ON c."id" = p."categoryId"
    ${variantJoin} "ProductVariant" v ON v."productId" = p."id"
    WHERE ${Prisma.join(where, " AND ")}
    GROUP BY p."id"
    ${having}`;
  const coll = Prisma.raw(await nameCollation());
  const order =
    f.sort === "price_asc" ? Prisma.sql`m."minPrice" ASC NULLS LAST, m."name" COLLATE ${coll} ASC`
    : f.sort === "price_desc" ? Prisma.sql`m."minPrice" DESC NULLS LAST, m."name" COLLATE ${coll} ASC`
    : f.sort === "name" ? Prisma.sql`m."name" COLLATE ${coll} ASC`
    : Prisma.sql`m."sortOrder" ASC, m."name" COLLATE ${coll} ASC`;
  const [ids, [{ total }]] = await Promise.all([
    db.$queryRaw<Array<{ id: string }>>`WITH m AS (${matching}) SELECT m."id" FROM m ORDER BY ${order}, m."id" ASC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    db.$queryRaw<Array<{ total: bigint }>>`WITH m AS (${matching}) SELECT COUNT(*) AS "total" FROM m`,
  ]);
  const vf = variantFilter(f);
  const include = vf ? { ...productInclude, variants: { ...productInclude.variants, where: vf } } : productInclude;
  const rows: ProductWithVariants[] = ids.length ? await db.product.findMany({ where: { id: { in: ids.map((r) => r.id) } }, include }) : [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const totalN = Number(total);
  return { items: ids.map((r) => byId.get(r.id)!).filter(Boolean), total: totalN, page, pageSize, pageCount: Math.max(1, Math.ceil(totalN / pageSize)) };
}

/** Teljes (legfeljebb CATALOG_MAX_PAGE_SIZE elemű) lista – kis listákhoz; a katalógus a searchProducts-ot lapozza. */
export async function listProducts(f: ProductFilter = {}) {
  return (await searchProducts(f, { pageSize: CATALOG_MAX_PAGE_SIZE })).items;
}

export async function getProductBySlug(slug: string) {
  return db.product.findFirst({
    where: { slug, status: "ACTIVE" },
    include: {
      ...productInclude,
      documents: { where: { isPublic: true }, orderBy: { kind: "asc" } },
      accessoryLinks: { include: { accessory: { include: { variants: { include: { inventory: SELLABLE_INVENTORY, volumeTiers: true } }, images: true, category: true } } } },
    },
  });
}

export async function getCategories() {
  return db.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { products: { where: { status: "ACTIVE" } } } } } });
}

/** A katalógusban szereplő márkák (szűrőhöz). */
export async function getBrands(): Promise<string[]> {
  const rows = await db.product.findMany({ where: { status: "ACTIVE", brand: { not: null } }, distinct: ["brand"], select: { brand: true }, orderBy: { brand: "asc" } });
  return rows.map((r) => r.brand!).filter(Boolean);
}
