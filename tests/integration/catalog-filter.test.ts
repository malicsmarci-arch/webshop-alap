import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { getBrands, listProducts } from "@/server/services/catalog";

/** Független elvárás: márka a terméken, ár a változaton (a kártyán csak a feltételnek megfelelő változatok maradnak). */
async function expected(f: { brand?: string; minPrice?: number; maxPrice?: number }) {
  const products = await db.product.findMany({ where: { status: "ACTIVE" }, include: { variants: true } });
  const out = new Map<string, string[]>();
  for (const p of products) {
    if (f.brand && p.brand !== f.brand) continue;
    const vs = p.variants.filter((v) => (f.minPrice === undefined || v.priceNet >= f.minPrice) && (f.maxPrice === undefined || v.priceNet <= f.maxPrice));
    if (vs.length) out.set(p.slug, vs.map((v) => v.sku).sort());
  }
  return out;
}
const actual = async (f: { brand?: string; minPrice?: number; maxPrice?: number }) => new Map((await listProducts(f)).map((p) => [p.slug, p.variants.map((v) => v.sku).sort()]));

describe("katalógus – márka- és árszűrő", () => {
  it("a márkalista csak aktív termékek márkáit adja, ábécérendben", async () => {
    const brands = await getBrands();
    expect(brands.length).toBeGreaterThanOrEqual(3);
    expect([...brands].sort((a, b) => a.localeCompare(b))).toEqual(brands);
  });

  it("márkánként egyezik a független elvárással", async () => {
    for (const brand of await getBrands()) expect(await actual({ brand })).toEqual(await expected({ brand }));
  });

  it("az árszűrő változat-szinten szűr: a 2 990 Ft-os változatok nem kerülnek a 3 000–5 000 Ft-os találatba", async () => {
    const f = { minPrice: 3_000, maxPrice: 5_000 };
    const got = await actual(f);
    expect(got).toEqual(await expected(f));
    expect(got.has("keramia-bogre-3dl")).toBe(false);
    expect(got.get("illatgyertya")).toEqual(["MB-CNDL-COT-150", "MB-CNDL-ROSE-150", "MB-CNDL-VAN-150"]); // az 500 g-os (11 900 Ft) kimarad
  });

  it("márka + ár együtt is ugyanarra a termékre/változatra vonatkozik", async () => {
    const f = { brand: "Példa Műhely (fiktív)", minPrice: 10_000 };
    expect(await actual(f)).toEqual(await expected(f));
  });

  it("szűrő nélkül minden változat megmarad a kártyán, a vázlat termék nem látszik", async () => {
    const all = await actual({});
    expect(all).toEqual(await expected({}));
    expect(all.get("keramia-bogre-3dl")).toHaveLength(8);
    expect(all.has("oszi-kollekcio-vazlat")).toBe(false);
  });
});
