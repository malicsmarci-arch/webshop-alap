import type { Metadata } from "next";
import { getCart, priceCart } from "@/server/services/cart";
import { getCurrentUser } from "@/server/auth/session";
import { CartLines, CheckoutCta, CouponForm, ShippingEstimator } from "@/components/shop/cart-view";
import { toCartLines } from "@/components/shop/cart-data";
import { OrderSummary } from "@/components/shop/order-summary";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Kosár", robots: { index: false } };

export default async function CartPage() {
  const [cart, user] = await Promise.all([getCart(), getCurrentUser()]);
  const priced = await priceCart(cart, user);
  const lines = toCartLines(priced);
  const b2b = priced.ctx.customerType === "B2B";
  const blocked = lines.some((l) => !l.isAvailable || (l.quantity > l.available && !l.leadTimeDays));
  return (
    <div className="container-page py-10 md:py-14">
      <PageHeader eyebrow="Vásárlás" title="Kosár" />
      {lines.length === 0 ? (
        <div className="mt-8"><EmptyState title="A kosár üres" description="Böngésszen a termékek között – a kiválasztott változatokat a termékoldalon teheti kosárba." action={<div className="flex gap-2"><ButtonLink href="/termekek">Termékek</ButtonLink><ButtonLink href="/utmutatok" variant="outline">Útmutatók</ButtonLink></div>} /></div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-4">
            <CartLines lines={lines} b2b={b2b} />
            {b2b && <Notice kind="info">Partneri árakkal számolunk (nettó + ÁFA). Nagyobb tételekhez egyedi szállítási ajánlatot adunk.</Notice>}
          </div>
          <aside className="h-fit space-y-6 rounded-[var(--radius-xl)] border border-line bg-white/80 p-6 lg:sticky lg:top-24">
            <OrderSummary totals={priced.totals} b2b={b2b} />
            {blocked && <Notice kind="warning">A kosárban nem rendelhető vagy hiányzó készletű tétel van – módosítsa a mennyiséget.</Notice>}
            <CheckoutCta disabled={blocked} />
            <div className="space-y-5 border-t border-line pt-5">
              <CouponForm current={priced.couponCode} status={priced.totals.coupon} />
              <ShippingEstimator />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
