import Link from "next/link";
import { ProductImage, Swatch, isPlaceholder } from "@/components/shop/product-image";
import { DemoBadge, Badge } from "@/components/ui/badge";
import { formatHuf } from "@/lib/format";
import { availableStock, minPriceNet, type ProductWithVariants } from "@/server/services/catalog";

export function ProductCard({ p, b2b = false }: { p: ProductWithVariants; b2b?: boolean }) {
  const min = minPriceNet(p);
  const inStock = p.variants.some((v) => availableStock(v) > 0);
  const quoteOnly = (p.attributes as Record<string, unknown> | null)?.quoteOnly === true;
  const colors = Array.from(new Map(p.variants.filter((v) => v.colorHex).map((v) => [v.colorHex!, v.name])).entries());
  const img = p.images[0];
  return (
    <Link href={`/termek/${p.slug}`} className="group block" data-testid="product-card">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-lg)] bg-sand">
        <ProductImage src={img?.src} alt={img?.alt ?? p.name} name={p.name} color={colors[0]?.[0]} className="size-full transition-transform duration-700 ease-[var(--ease-out-soft)] group-hover:scale-[1.04]" />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <Badge tone="dark">{p.category.name}</Badge>
          {p.isDemo && <DemoBadge label="Demó" />}
        </div>
        {isPlaceholder(img?.src) && <span className="absolute right-3 bottom-3 rounded-full bg-white/85 px-2 py-0.5 text-[0.65rem] text-muted">illusztráció</span>}
      </div>
      <div className="mt-3 space-y-1.5">
        {p.brand && <p className="text-xs tracking-wide text-muted uppercase">{p.brand}</p>}
        <h3 className="text-[1.02rem] leading-snug font-medium text-ink group-hover:text-oak-dark">{p.name}</h3>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm tabular">
            {quoteOnly ? <span className="text-oak-dark">Ajánlat alapján</span> : <><span className="font-medium">{formatHuf(b2b ? min : min + Math.round(min * p.vatRate / 100))}</span>{p.variants.length > 1 && <span className="text-muted">-tól</span>}{b2b && <span className="text-xs text-muted"> + ÁFA</span>}</>}
          </p>
          {!quoteOnly && <span className={`text-xs ${inStock ? "text-moss" : "text-amber"}`}>{inStock ? "Raktáron" : "Rendelhető"}</span>}
        </div>
        {colors.length > 1 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5" aria-label="Elérhető színek">
            {colors.slice(0, 12).map(([hex, name]) => <Swatch key={hex} color={hex} title={name} />)}
            {colors.length > 12 && <span className="text-xs text-muted">+{colors.length - 12}</span>}
          </div>
        )}
      </div>
    </Link>
  );
}
