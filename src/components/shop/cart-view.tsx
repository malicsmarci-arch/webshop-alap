"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { Trash2, Truck } from "lucide-react";
import { applyCouponAction, shippingPreviewAction, updateCartItemAction } from "@/app/actions/cart";
import { QtyInput } from "./add-to-cart";
import { ProductImage } from "@/components/shop/product-image";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { Badge } from "@/components/ui/badge";
import { formatHuf } from "@/lib/format";
import type { ShippingOption } from "@/domain/shipping/shipping";

export interface CartLineView {
  id: string;
  productName: string;
  productSlug: string;
  variantName: string;
  sku: string;
  quantity: number;
  colorHex: string | null;
  imageSrc: string | null;
  unitNet: number;
  listNet: number;
  lineNet: number;
  discountNet: number;
  vatRate: number;
  available: number;
  leadTimeDays: number | null;
  isAvailable: boolean;
  unitLabel: string;
  rule: string;
}

export function CartLines({ lines, b2b }: { lines: CartLineView[]; b2b: boolean }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const upd = (id: string, q: number) => start(async () => { const r = await updateCartItemAction(id, q); setErr(r.ok ? null : r.error); });
  return (
    <div className={pending ? "opacity-70 transition-opacity" : ""}>
      {err && <Notice kind="error" className="mb-4">{err}</Notice>}
      <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-white/70">
        {lines.map((l) => {
          const unit = b2b ? l.unitNet : l.unitNet + Math.round((l.unitNet * l.vatRate) / 100);
          const line = b2b ? l.lineNet : l.lineNet + Math.round((l.lineNet * l.vatRate) / 100);
          const short = l.quantity > l.available;
          return (
            <li key={l.id} className="flex gap-4 p-4" data-testid="cart-line">
              <Link href={`/termek/${l.productSlug}`} className="size-20 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-sand md:size-24">
                <ProductImage src={l.imageSrc} alt="" name={l.productName} color={l.colorHex} className="size-full" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <Link href={`/termek/${l.productSlug}`} className="font-medium hover:text-oak-dark">{l.productName}</Link>
                  <p className="text-sm text-muted">{l.variantName} · <span className="tabular">{l.sku}</span></p>
                  <div className="flex flex-wrap gap-1.5">
                    {l.rule !== "list" && <Badge tone="success">{l.rule === "volume" ? "Mennyiségi kedvezmény" : "Partneri ár"}</Badge>}
                    {!l.isAvailable ? <Badge tone="danger">Nem rendelhető</Badge> : short ? <Badge tone="warning">{l.leadTimeDays ? `${l.quantity - Math.max(0, l.available)} ${l.unitLabel} rendelésre (~${l.leadTimeDays} nap)` : `Csak ${Math.max(0, l.available)} ${l.unitLabel} érhető el`}</Badge> : null}
                  </div>
                  <p className="text-xs text-muted tabular">{formatHuf(unit)} / {l.unitLabel}{b2b ? " + ÁFA" : ""}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:flex-col sm:items-end">
                  <QtyInput value={l.quantity} onChange={(q) => upd(l.id, q)} label={`${l.productName} mennyisége`} />
                  <p className="min-w-24 text-right font-medium tabular">{formatHuf(line)}</p>
                  <button type="button" onClick={() => upd(l.id, 0)} className="flex items-center gap-1 text-xs text-muted hover:text-rust" aria-label={`${l.productName} eltávolítása`}><Trash2 className="size-3.5" /> Törlés</button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function CouponForm({ current, status }: { current: string | null; status: { applied: boolean; reason?: string } | null }) {
  const [state, action, pending] = useActionState(applyCouponAction, null);
  return (
    <form action={action} className="space-y-2">
      <label htmlFor="coupon" className="text-sm font-medium">Kuponkód</label>
      <div className="flex gap-2">
        <Input id="coupon" name="code" defaultValue={current ?? ""} placeholder="pl. DEMO10" className="h-10 uppercase" autoCapitalize="characters" />
        <Button size="sm" variant="secondary" className="h-10" disabled={pending}>Beváltás</Button>
      </div>
      {current && <button name="remove" value="1" className="text-xs text-muted underline">Kupon eltávolítása</button>}
      {state && !state.ok && <p className="text-xs text-rust" role="alert">{state.error}</p>}
      {current && status && !status.applied && <p className="text-xs text-amber" role="status">{status.reason}</p>}
      {current && status?.applied && <p className="text-xs text-moss" role="status">A(z) {current} kupon érvényes.</p>}
    </form>
  );
}

export function ShippingEstimator() {
  const [pc, setPc] = useState("");
  const [opts, setOpts] = useState<ShippingOption[] | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <label htmlFor="pc" className="flex items-center gap-1.5 text-sm font-medium"><Truck className="size-4" aria-hidden /> Szállítási lehetőségek</label>
      <div className="flex gap-2">
        <Input id="pc" inputMode="numeric" maxLength={4} placeholder="Irányítószám" value={pc} onChange={(e) => setPc(e.target.value.replace(/\D/g, ""))} className="h-10" />
        <Button size="sm" variant="secondary" className="h-10" disabled={pending || pc.length !== 4} onClick={() => start(async () => { const r = await shippingPreviewAction(pc); setOpts(r.ok ? r.data.options : []); })}>Mutasd</Button>
      </div>
      {opts && (
        <ul className="space-y-1.5 text-sm" aria-live="polite">
          {opts.map((o) => (
            <li key={o.code} className={o.available ? "" : "text-muted line-through decoration-stone"}>
              <span className="font-medium">{o.name}</span>: {o.available ? (o.requiresQuote ? <span className="text-amber">egyedi ajánlat</span> : <>{formatHuf(o.priceNet! + Math.round(o.priceNet! * 0.27))}{o.isDemoRate && <span className="text-xs text-amber"> (DEMÓ tarifa)</span>}</>) : <span className="no-underline">{o.reason}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CheckoutCta({ disabled }: { disabled: boolean }) {
  return <ButtonLink href="/penztar" size="lg" className={`w-full ${disabled ? "pointer-events-none opacity-50" : ""}`} aria-disabled={disabled} data-testid="go-checkout">Tovább a pénztárhoz</ButtonLink>;
}
