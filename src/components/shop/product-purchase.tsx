"use client";
import { useMemo, useState, useTransition } from "react";
import { ShoppingBag } from "lucide-react";
import { addToCartAction } from "@/app/actions/cart";
import { Button } from "@/components/ui/button";
import { AddToCart } from "./add-to-cart";
import { ProductImage, isPlaceholder } from "./product-image";
import { formatHuf } from "@/lib/format";
import { cn } from "@/lib/cn";

export interface VariantView {
  id: string;
  sku: string;
  name: string;
  colorHex: string | null;
  unitNet: number;
  listNet: number;
  vatRate: number;
  available: number;
  isAvailable: boolean;
  leadTimeDays: number | null;
  tiers: Array<{ minQty: number; discountPct: number }>;
}

export function ProductPurchase({ variants, b2b, quoteOnly, unitLabel }: { variants: VariantView[]; b2b: boolean; quoteOnly: boolean; unitLabel: string }) {
  const firstAvail = variants.find((v) => v.isAvailable) ?? variants[0];
  const [id, setId] = useState(firstAvail?.id);
  const v = useMemo(() => variants.find((x) => x.id === id) ?? variants[0], [id, variants]);
  if (!v) return null;
  const gross = v.unitNet + Math.round((v.unitNet * v.vatRate) / 100);
  const listGross = v.listNet + Math.round((v.listNet * v.vatRate) / 100);
  const stockText = !v.isAvailable ? "Jelenleg nem rendelhető" : v.available > 0 ? `Raktáron (${v.available} ${unitLabel})` : v.leadTimeDays ? `Rendelésre, kb. ${v.leadTimeDays} nap` : "Elfogyott";
  const stockTone = !v.isAvailable || (v.available <= 0 && !v.leadTimeDays) ? "text-rust" : v.available > 0 ? "text-moss" : "text-amber";

  return (
    <div className="space-y-6">
      {variants.length > 1 && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Változat: <span className="font-normal text-muted">{v.name}</span></legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {variants.map((x) => (
              <label key={x.id} className={cn("flex cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border p-2.5 text-sm transition-colors", x.id === v.id ? "border-ink bg-white" : "border-stone hover:border-graphite", !x.isAvailable && "border-dashed bg-paper-2")}>
                <input type="radio" name="variant" value={x.id} checked={x.id === v.id} onChange={() => setId(x.id)} className="sr-only" />
                {x.colorHex ? <span className="size-7 shrink-0 rounded-full border border-black/10" style={{ background: x.colorHex }} aria-hidden /> : null}
                <span className="leading-tight">{x.name}{!x.isAvailable && <span className="block text-xs text-rust">nem elérhető</span>}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {!quoteOnly && (
        <div className="space-y-1" data-testid="product-price">
          <p className="text-3xl tabular">
            {formatHuf(b2b ? v.unitNet : gross)}
            <span className="ml-2 text-sm text-muted">/ {unitLabel} {b2b ? "+ ÁFA" : ""}</span>
          </p>
          {v.unitNet < v.listNet && <p className="text-sm text-muted">Listaár: <s>{formatHuf(b2b ? v.listNet : listGross)}</s> · partneri ár</p>}
          <p className="text-xs text-muted">{b2b ? `Bruttó ${formatHuf(gross)}` : `Nettó ${formatHuf(v.unitNet)} + 27% ÁFA`} · DEMÓ ár</p>
          {v.tiers.length > 0 && <p className="text-xs text-oak-dark">Mennyiségi kedvezmény: {v.tiers.map((t) => `${t.minQty} ${unitLabel}-tól ${t.discountPct}%`).join(", ")}</p>}
          <p className={cn("pt-1 text-sm font-medium", stockTone)}>{stockText}</p>
        </div>
      )}

      {quoteOnly ? (
        <p className="text-sm text-muted">Erre a termékre egyedi ajánlatot adunk – írjon nekünk az elérhetőségeink egyikén.</p>
      ) : (
        <AddToCart key={v.id} variantId={v.id} unitLabel={unitLabel} disabled={!v.isAvailable || (v.available <= 0 && !v.leadTimeDays)} disabledReason={!v.isAvailable ? "Ez a változat jelenleg nem rendelhető." : v.available <= 0 && !v.leadTimeDays ? "Elfogyott – kérjen értesítést." : undefined} />
      )}

      <p className="text-xs text-muted">Cikkszám: <span className="tabular">{v.sku}</span></p>
      {!quoteOnly && <MobileBuyBar variantId={v.id} price={b2b ? v.unitNet : gross} b2b={b2b} unitLabel={unitLabel} disabled={!v.isAvailable || (v.available <= 0 && !v.leadTimeDays)} />}
    </div>
  );
}

export interface GalleryImage {
  src: string;
  alt: string;
}

/** Termékképek: fotók (feltöltött / statikus), ezek hiányában a változatok színéből helyőrző. */
export function ProductGallery({ images, variants, name }: { images: GalleryImage[]; variants: VariantView[]; name: string }) {
  const swatches = Array.from(new Map(variants.filter((v) => v.colorHex).map((v) => [v.colorHex!, v.name])).entries());
  const slides: Array<{ src: string | null; alt: string; color: string | null }> = images.length
    ? images.map((im) => ({ src: im.src, alt: im.alt, color: swatches[0]?.[0] ?? null }))
    : swatches.length
      ? swatches.map(([hex, vname]) => ({ src: null, alt: `${name} – ${vname}`, color: hex }))
      : [{ src: null, alt: name, color: null }];
  const [i, setI] = useState(0);
  const cur = slides[Math.min(i, slides.length - 1)]!;
  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-xl)] bg-sand">
        <ProductImage src={cur.src} alt={cur.alt} name={name} color={cur.color} className="size-full" />
        {isPlaceholder(cur.src) && <span className="absolute right-3 bottom-3 rounded-full bg-white/85 px-2.5 py-1 text-xs text-muted">Illusztráció – nem termékfotó</span>}
      </div>
      {slides.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Képek">
          {slides.map((sl, k) => (
            <button key={`${sl.src ?? sl.color}-${k}`} role="tab" aria-selected={k === i} aria-label={sl.alt} onClick={() => setI(k)} className={cn("size-16 overflow-hidden rounded-[var(--radius-md)] border-2", k === i ? "border-ink" : "border-transparent opacity-80 hover:opacity-100")}>
              <ProductImage src={sl.src} alt="" name={name} color={sl.color} className="size-full" monogram={false} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Mobilon alul tapadó vásárlósáv: ár + azonnali kosárba tétel (1 egység). */
function MobileBuyBar({ variantId, price, b2b, unitLabel, disabled }: { variantId: string; price: number; b2b: boolean; unitLabel: string; disabled: boolean }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 px-4 py-3 shadow-[var(--shadow-lift)] backdrop-blur md:hidden">
      <div className="flex items-center justify-between gap-3">
        <p className="tabular"><span className="text-lg font-medium">{formatHuf(price)}</span><span className="text-xs text-muted"> / {unitLabel}{b2b ? " + ÁFA" : ""}</span></p>
        <Button
          size="md"
          disabled={disabled || pending}
          onClick={() => start(async () => { const r = await addToCartAction({ variantId, quantity: 1 }); setDone(r.ok ? "Kosárban" : r.error); })}
        >
          <ShoppingBag className="size-4" aria-hidden /> {pending ? "…" : done === "Kosárban" ? "Kosárban" : "Kosárba"}
        </Button>
      </div>
      {done && done !== "Kosárban" && <p role="alert" className="mt-1 text-xs text-rust">{done}</p>}
      <span className="sr-only" aria-live="polite">{done === "Kosárban" ? "A termék a kosárba került." : ""}</span>
    </div>
  );
}
