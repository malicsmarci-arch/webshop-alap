import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { availableStock, minPriceNet, productInclude, searchProducts, variantFilter, CATALOG_MAX_PAGE_SIZE, type ProductFilter, type ProductWithVariants } from "@/server/services/catalog";

/**
 * Referencia: a korábbi, memóriában szűrő és rendező megvalósítás (a teljes katalógus betöltésével).
 * Az új, adatbázis-oldali lapozott lekérdezésnek ugyanazt kell adnia – sorrendre és variánsokra is.
 */
async function reference(f: ProductFilter): Promise<ProductWithVariants[]> {
  const where: Record<string, unknown> = { status: "ACTIVE" };
  if (f.category) where.category = { slug: f.category };
  if (f.brand) where.brand = f.brand;
  if (f.q) {
    const q = f.q.trim().slice(0, 80);
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { shortDescription: { contains: q, mode: "insensitive" } },
      { sku: { contains: q, mode: "insensitive" } },
      { brand: { contains: q, mode: "insensitive" } },
      { variants: { some: { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] } } },
    ];
  }
  const vf = variantFilter(f);
  if (vf) where.variants = { some: vf };
  const include = vf ? { ...productInclude, variants: { ...productInclude.variants, where: vf } } : productInclude;
  let products = (await db.product.findMany({ where, include, orderBy: [{ sortOrder: "asc" }] })) as ProductWithVariants[];
  if (f.inStock) products = products.filter((p) => p.variants.some((v) => availableStock(v) > 0));
  const byName = (a: ProductWithVariants, b: ProductWithVariants) => a.name.localeCompare(b.name, "hu");
  if (f.sort === "price_asc") products.sort((a, b) => minPriceNet(a) - minPriceNet(b) || byName(a, b));
  else if (f.sort === "price_desc") products.sort((a, b) => minPriceNet(b) - minPriceNet(a) || byName(a, b));
  else if (f.sort === "name") products.sort(byName);
  else products.sort((a, b) => a.sortOrder - b.sortOrder || byName(a, b));
  return products;
}
const shape = (ps: ProductWithVariants[]) => ps.map((p) => `${p.slug}[${p.variants.map((v) => v.sku).sort().join(",")}]`);

describe("katalógus – adatbázis-oldali lapozás (audit R16)", async () => {
  const brands = [...new Set((await db.product.findMany({ where: { brand: { not: null } }, select: { brand: true } })).map((p) => p.brand!))];
  const cats = (await db.category.findMany({ select: { slug: true } })).map((c) => c.slug);
  const filters: ProductFilter[] = [
    {},
    { inStock: true },
    { minPrice: 3_000, maxPrice: 5_000 },
    { minPrice: 3_000, maxPrice: 5_000, inStock: true },
    { q: "gyertya" },
    { q: "cherry" },
    { q: "mb-lamp" },
    { q: "minta manufaktúra" },
    ...brands.map((brand) => ({ brand })),
    ...cats.map((category) => ({ category })),
    ...cats.map((category) => ({ category, inStock: true, sort: "price_asc" as const })),
  ];
  const sorts: Array<ProductFilter["sort"]> = ["featured", "price_asc", "price_desc", "name"];

  for (const base of filters)
    for (const sort of sorts) {
      const f = { ...base, sort: base.sort ?? sort };
      it(`egyezik a referenciával: ${JSON.stringify(f)}`, async () => {
        const ref = await reference(f);
        const all = await searchProducts(f, { pageSize: CATALOG_MAX_PAGE_SIZE });
        expect(all.total).toBe(ref.length);
        expect(shape(all.items)).toEqual(shape(ref));
      });
    }

  it("lapozás: a lapok egymás után a teljes listát adják, átfedés és kihagyás nélkül", async () => {
    const full = await searchProducts({}, { pageSize: CATALOG_MAX_PAGE_SIZE });
    expect(full.total).toBeGreaterThan(3);
    const ids: string[] = [];
    const first = await searchProducts({}, { page: 1, pageSize: 2 });
    for (let page = 1; page <= first.pageCount; page++) {
      const r = await searchProducts({}, { page, pageSize: 2 });
      expect(r.items.length).toBeLessThanOrEqual(2);
      expect(r.total).toBe(full.total);
      ids.push(...r.items.map((p) => p.id));
    }
    expect(ids).toEqual(full.items.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("tartományon kívüli lap: üres, de a darabszám helyes; az oldalméret korlátozott", async () => {
    const r = await searchProducts({}, { page: 999, pageSize: 5 });
    expect(r.items).toEqual([]);
    expect(r.total).toBeGreaterThan(0);
    expect((await searchProducts({}, { pageSize: 10_000 })).pageSize).toBe(CATALOG_MAX_PAGE_SIZE);
    expect((await searchProducts({}, { page: -3, pageSize: 0 })).page).toBe(1);
  });

  it("a keresőszó helyettesítő karakterei (% és _) szó szerint értendők", async () => {
    expect((await searchProducts({ q: "%" })).total).toBe(0);
    expect((await searchProducts({ q: "_" })).total).toBe(0);
  });
});
