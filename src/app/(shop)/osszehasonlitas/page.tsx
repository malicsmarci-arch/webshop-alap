import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/db";
import { productInclude, availableStock, minPriceNet } from "@/server/services/catalog";
import { ProductImage } from "@/components/shop/product-image";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { formatHuf, gross } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Termék-összehasonlítás", robots: { index: false, follow: true } };

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const slugs = ((await searchParams).t ?? "").split(",").map((s) => s.trim()).filter((s) => /^[a-z0-9-]{1,120}$/.test(s)).slice(0, 4);
  const products = slugs.length ? await db.product.findMany({ where: { slug: { in: slugs }, status: "ACTIVE" }, include: productInclude }) : [];
  if (products.length < 2) {
    return <div className="container-page py-14"><PageHeader eyebrow="Összehasonlítás" title="Termék-összehasonlítás" /><div className="mt-8"><EmptyState title="Válasszon legalább két terméket" description="A termékoldalakon az „Összehasonlítás” gombbal adhat hozzá legfeljebb 4 terméket." action={<ButtonLink href="/termekek">Termékek</ButtonLink>} /></div></div>;
  }
  const attrKeys = Array.from(new Set(products.flatMap((p) => Object.keys((p.attributes as Record<string, unknown> | null) ?? {})))).filter((k) => k !== "quoteOnly");
  const rows: Array<[string, (p: (typeof products)[number]) => React.ReactNode]> = [
    ["Kategória", (p) => p.category.name],
    ["Márka", (p) => p.brand ?? "–"],
    ["Ár (bruttó)", (p) => `${formatHuf(gross(minPriceNet(p)))}${p.variants.length > 1 ? "-tól" : ""}`],
    ["Változatok", (p) => (p.variants.length > 1 ? `${p.variants.length} db` : "–")],
    ["Készlet", (p) => (p.variants.some((v) => availableStock(v) > 0) ? "Raktáron" : "Rendelhető")],
    ...attrKeys.map((k) => [k, (p: (typeof products)[number]) => String(((p.attributes as Record<string, unknown> | null) ?? {})[k] ?? "–")] as [string, (p: (typeof products)[number]) => React.ReactNode]),
  ];
  return (
    <div className="container-page py-10 md:py-14">
      <PageHeader eyebrow="Összehasonlítás" title="Termék-összehasonlítás" description="A kiválasztott termékek fő adatai egymás mellett." />
      <div className="mt-8 overflow-x-auto rounded-[var(--radius-xl)] border border-line bg-white/80">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr><th className="w-48 p-4 text-left text-xs font-medium text-muted uppercase" scope="col">Jellemző</th>
              {products.map((p) => (
                <th key={p.id} scope="col" className="p-4 text-left align-top font-normal">
                  <div className="mb-3 aspect-[4/3] w-full max-w-48 overflow-hidden rounded-[var(--radius-md)]"><ProductImage src={p.images[0]?.src} alt={p.name} name={p.name} color={p.variants.find((v) => v.colorHex)?.colorHex} className="size-full" /></div>
                  <Link href={`/termek/${p.slug}`} className="font-medium hover:text-oak-dark">{p.name}</Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(([label, fn]) => (
              <tr key={label}><th scope="row" className="p-4 text-left font-medium text-muted">{label}</th>{products.map((p) => <td key={p.id} className="p-4 tabular">{fn(p)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
