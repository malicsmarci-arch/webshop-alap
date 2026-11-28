import Link from "next/link";
import { redirect } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { ProductCard } from "./product-card";
import { Breadcrumbs, EmptyState, PageHeader } from "@/components/ui/misc";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { getBrands, getCategories, searchProducts, type ProductFilter } from "@/server/services/catalog";
import { getCurrentUser } from "@/server/auth/session";
import { partnerContextOf } from "@/server/auth/guards";
import { cn } from "@/lib/cn";
import { DivisionTag } from "@/components/brand/logo";

export type CatalogSearchParams = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const num = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : undefined);

export function parseFilter(sp: CatalogSearchParams, category?: string): ProductFilter {
  return {
    category,
    q: one(sp.q),
    brand: one(sp.marka),
    // a felületen bruttó árat ad meg a vevő; a szűrő nettóra számol
    minPrice: num(one(sp.ar_min)) !== undefined ? Math.floor(num(one(sp.ar_min))! / 1.27) : undefined,
    maxPrice: num(one(sp.ar_max)) !== undefined ? Math.ceil(num(one(sp.ar_max))! / 1.27) : undefined,
    inStock: one(sp.keszleten) === "1",
    sort: (one(sp.rendezes) as ProductFilter["sort"]) ?? "featured",
  };
}

export async function CatalogView({ sp, categorySlug, title, description, eyebrow, seoBody, division = false }: { sp: CatalogSearchParams; categorySlug?: string; title: string; description?: string; eyebrow?: string; seoBody?: React.ReactNode; division?: boolean }) {
  const filter = parseFilter(sp, categorySlug);
  const page = num(one(sp.oldal)) ?? 1;
  const [result, categories, brands, user] = await Promise.all([searchProducts(filter, { page }), getCategories(), getBrands(), getCurrentUser()]);
  const products = result.items;
  // tartományon kívüli oldalszám (pl. régi link, közben szűkült a kínálat): az utolsó létező oldalra
  if (products.length === 0 && result.total > 0) redirect(pageHref(sp, categorySlug ? `/termekek/${categorySlug}` : sp.q !== undefined ? "/kereses" : "/termekek", result.pageCount));
  const b2b = !!partnerContextOf(user);
  const action = categorySlug ? `/termekek/${categorySlug}` : sp.q !== undefined ? "/kereses" : "/termekek";
  const activeCount = [filter.brand, filter.minPrice, filter.maxPrice, filter.inStock || undefined].filter(Boolean).length;

  const renderForm = (idp: string) => (
          <form action={action} method="get" className="mt-4 space-y-4 text-sm">
      {sp.q !== undefined && <div><label htmlFor={`${idp}-q`} className="mb-1 block font-medium">Keresés</label><Input id={`${idp}-q`} name="q" defaultValue={filter.q} /></div>}
      {brands.length > 0 && (
        <div>
          <label htmlFor={`${idp}-marka`} className="mb-1 block font-medium">Márka</label>
          <Select id={`${idp}-marka`} name="marka" defaultValue={filter.brand ?? ""}>
            <option value="">Bármely</option>
            {brands.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
        </div>
      )}
      <fieldset>
        <legend className="mb-1 font-medium">Bruttó ár (Ft)</legend>
        <div className="flex items-center gap-2">
          <Input aria-label="Minimum ár" name="ar_min" inputMode="numeric" placeholder="min" defaultValue={one(sp.ar_min)} className="h-9" />
          <span aria-hidden>–</span>
          <Input aria-label="Maximum ár" name="ar_max" inputMode="numeric" placeholder="max" defaultValue={one(sp.ar_max)} className="h-9" />
        </div>
      </fieldset>
      <label className="flex items-center gap-2"><input type="checkbox" name="keszleten" value="1" defaultChecked={filter.inStock} className="size-4 accent-[var(--color-oak-dark)]" /> Csak raktáron lévő</label>
      <div>
        <label htmlFor={`${idp}-rend`} className="mb-1 block font-medium">Rendezés</label>
        <Select id={`${idp}-rend`} name="rendezes" defaultValue={filter.sort}>
          <option value="featured">Kiemelt</option><option value="price_asc">Ár szerint növekvő</option><option value="price_desc">Ár szerint csökkenő</option><option value="name">Név szerint</option>
        </Select>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="flex-1">Szűrés</Button>
        <ButtonLink href={action} size="sm" variant="ghost">Törlés</ButtonLink>
      </div>
    </form>
  );

  return (
    <div className="container-page py-8 md:py-12">
      <Breadcrumbs items={[{ label: "Kezdőlap", href: "/" }, { label: "Termékek", href: categorySlug ? "/termekek" : undefined }, ...(categorySlug ? [{ label: title }] : [])]} />
      <PageHeader className="mt-6" eyebrow={eyebrow ?? (division || categorySlug ? <DivisionTag division="shop" className="text-muted" /> : "Termékek")} title={title} description={description} />

      <nav aria-label="Kategóriák" className="mt-8 flex gap-2 overflow-x-auto pb-1">
        <Link href="/termekek" className={cn("shrink-0 rounded-full border px-4 py-2 text-sm", !categorySlug ? "border-ink bg-ink text-paper" : "border-stone hover:border-ink")}>Összes</Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/termekek/${c.slug}`} aria-current={c.slug === categorySlug ? "page" : undefined} className={cn("shrink-0 rounded-full border px-4 py-2 text-sm", c.slug === categorySlug ? "border-ink bg-ink text-paper" : "border-stone hover:border-ink")}>
            {c.name} <span>({c._count.products})</span>
          </Link>
        ))}
      </nav>

      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        {/* mobil/tablet: összecsukott szűrő a találatok fölött; asztali: mindig nyitott oldalsáv */}
        <details className="rounded-[var(--radius-lg)] border border-line bg-white/60 p-4 lg:hidden">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium ">
            <SlidersHorizontal className="size-4" aria-hidden /> Szűrés {activeCount > 0 && <span className="rounded-full bg-oak-dark px-2 text-xs text-white">{activeCount}</span>}
          </summary>
          {renderForm("m")}
        </details>
        <aside aria-label="Szűrés" className="hidden h-fit rounded-[var(--radius-lg)] border border-line bg-white/60 p-4 lg:block">
          <p className="flex items-center gap-2 text-sm font-medium"><SlidersHorizontal className="size-4" aria-hidden /> Szűrés {activeCount > 0 && <span className="rounded-full bg-oak-dark px-2 text-xs text-white">{activeCount}</span>}</p>
          {renderForm("d")}
        </aside>

        <section aria-label="Találatok">
          <p className="mb-4 text-sm text-muted" aria-live="polite">{result.total} termék{result.pageCount > 1 && ` · ${result.page}. oldal / ${result.pageCount}`}{b2b && " · partneri nettó árak"}</p>
          {products.length === 0 ? (
            <EmptyState title="Nincs a szűrésnek megfelelő termék" description="Próbáljon kevesebb szűrőfeltételt." action={<ButtonLink href={action} variant="outline">Szűrők törlése</ButtonLink>} />
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6">
              {products.map((p) => <ProductCard key={p.id} p={p} b2b={b2b} />)}
            </div>
          )}
          {result.pageCount > 1 && <Pagination sp={sp} base={action} page={result.page} pageCount={result.pageCount} />}
          {seoBody && <div className="prose-vf mt-16 max-w-3xl border-t border-line pt-8">{seoBody}</div>}
        </section>
      </div>
    </div>
  );
}

/** Lapcím: a szűrőket megtartja, csak az `oldal` paraméter változik. */
function pageHref(sp: CatalogSearchParams, base: string, p: number) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (k !== "oldal" && one(v) !== undefined) q.set(k, one(v)!);
  if (p > 1) q.set("oldal", String(p));
  const qs = q.toString();
  return qs ? `${base}?${qs}` : base;
}

/** Lapozó. */
function Pagination({ sp, base, page, pageCount }: { sp: CatalogSearchParams; base: string; page: number; pageCount: number }) {
  const href = (p: number) => pageHref(sp, base, p);
  return (
    <nav aria-label="Lapozás" className="mt-10 flex items-center justify-between gap-4 text-sm">
      {page > 1 ? <Link className="link" rel="prev" href={href(page - 1)}>← Előző oldal</Link> : <span />}
      <span className="text-muted">{page}. / {pageCount} oldal</span>
      {page < pageCount ? <Link className="link" rel="next" href={href(page + 1)}>Következő oldal →</Link> : <span />}
    </nav>
  );
}
