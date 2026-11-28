import { formatHuf } from "@/lib/format";
import type { Totals } from "@/domain/pricing/pricing";

export function OrderSummary({ totals, shippingLabel, b2b }: { totals: Totals; shippingLabel?: string; b2b?: boolean }) {
  const itemsGross = totals.itemsNet + totals.lines.reduce((s, l) => s + Math.round((l.lineNet * l.vatRate) / 100), 0);
  return (
    <dl className="space-y-2 text-sm tabular">
      <div className="flex justify-between"><dt className="text-muted">Termékek {b2b ? "(nettó)" : "(bruttó)"}</dt><dd>{formatHuf(b2b ? totals.itemsNet : itemsGross)}</dd></div>
      {totals.discountNet > 0 && <div className="flex justify-between text-moss"><dt>Kedvezmény ({totals.coupon?.code})</dt><dd>−{formatHuf(b2b ? totals.discountNet : Math.round(totals.discountNet * 1.27))}</dd></div>}
      <div className="flex justify-between"><dt className="text-muted">Szállítás{shippingLabel ? ` – ${shippingLabel}` : ""}</dt><dd>{totals.shippingNet === null ? <span className="text-amber">egyedi ajánlat / később</span> : formatHuf(b2b ? totals.shippingNet : totals.shippingNet + totals.shippingVat)}</dd></div>
      <div className="flex justify-between"><dt className="text-muted">ebből ÁFA (27%)</dt><dd>{formatHuf(totals.vatAmount)}</dd></div>
      <div className="flex items-baseline justify-between border-t border-line pt-3 text-base">
        <dt className="font-medium">Fizetendő (bruttó)</dt>
        <dd className="text-xl font-medium" data-testid="total-gross">{totals.totalGross === null ? formatHuf(totals.itemsGross) + " + szállítás" : formatHuf(totals.totalGross)}</dd>
      </div>
    </dl>
  );
}
