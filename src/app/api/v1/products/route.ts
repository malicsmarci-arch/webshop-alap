import { NextResponse } from "next/server";
import { searchProducts, availableStock, CATALOG_MAX_PAGE_SIZE } from "@/server/services/catalog";

/**
 * Nyilvános, csak olvasható katalógus API (v1) – pl. összehasonlító oldalakhoz, partnerek
 * számára. Belső adatot (bekerülési ár, pontos készlet) nem ad ki.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const int = (k: string) => (/^\d{1,6}$/.test(url.searchParams.get(k) ?? "") ? Number(url.searchParams.get(k)) : undefined);
  const result = await searchProducts({ category: url.searchParams.get("category") ?? undefined, q: url.searchParams.get("q")?.slice(0, 80) ?? undefined }, { page: int("page"), pageSize: int("limit") ?? 50 });
  const products = result.items;
  return NextResponse.json({
    data: products.map((p) => ({
      slug: p.slug, sku: p.sku, name: p.name, brand: p.brand, category: p.category.slug, isDemo: p.isDemo,
      variants: p.variants.map((v) => ({ id: v.id, sku: v.sku, name: v.name, colorHex: v.colorHex, priceNet: v.priceNet, vatRate: p.vatRate, currency: "HUF", inStock: availableStock(v) > 0, isAvailable: v.isAvailable })),
    })),
    meta: { count: products.length, total: result.total, page: result.page, pageSize: result.pageSize, pageCount: result.pageCount, maxPageSize: CATALOG_MAX_PAGE_SIZE, note: "DEMÓ adatok – fejlesztői környezet" },
  }, { headers: { "cache-control": "public, max-age=60" } });
}
