import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCart, priceCart } from "@/server/services/cart";
import { getCurrentUser } from "@/server/auth/session";
import { partnerContextOf } from "@/server/auth/guards";
import { db } from "@/server/db";
import { CheckoutForm } from "@/components/shop/checkout-form";
import { OrderSummary } from "@/components/shop/order-summary";
import { PageHeader } from "@/components/ui/misc";
import { formatHuf } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pénztár", robots: { index: false } };

export default async function CheckoutPage() {
  const [cart, user] = await Promise.all([getCart(), getCurrentUser()]);
  if (!cart || cart.items.length === 0) redirect("/kosar");
  const priced = await priceCart(cart, user);
  const pc = partnerContextOf(user);
  const addr = user ? await db.address.findFirst({ where: { userId: user.id }, orderBy: { isDefault: "desc" } }) : null;
  const biz = pc ? await db.businessAccount.findUnique({ where: { id: pc.businessAccountId } }) : null;
  const billing = (biz?.billingAddress as { postalCode?: string; city?: string; street?: string } | null) ?? null;
  const b2b = priced.ctx.customerType === "B2B";
  return (
    <div className="container-page py-10 md:py-14">
      <PageHeader eyebrow="Vásárlás" title="Pénztár" description={user ? `Bejelentkezve: ${user.name}` : "Vendégként vásárol – fiók nélkül is leadhatja a rendelést."} />
      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_380px] [&>*]:min-w-0">
        <CheckoutForm
          b2b={b2b}
          itemsGross={priced.totals.itemsGross}
          itemsNet={priced.totals.itemsNet - priced.totals.discountNet}
          freeShipping={priced.totals.coupon?.applied === true && (await db.coupon.findUnique({ where: { code: priced.couponCode ?? "" } }))?.type === "FREE_SHIPPING"}
          partnerTerms={pc?.paymentTermsDays ?? 0}
          prefill={{ email: user?.email, name: biz?.companyName ?? addr?.name ?? user?.name, phone: user?.phone ?? addr?.phone ?? undefined, taxNumber: biz?.taxNumber, postalCode: billing?.postalCode ?? addr?.postalCode, city: billing?.city ?? addr?.city, street: billing?.street ?? addr?.street }}
        />
        <aside className="h-fit space-y-4 rounded-[var(--radius-xl)] border border-line bg-white/80 p-6 lg:sticky lg:top-24">
          <h2 className="text-lg">Rendelés összesítő</h2>
          <ul className="space-y-2 text-sm">
            {priced.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3"><span>{i.quantity} × {i.productName}<span className="block text-xs text-muted">{i.variantName}</span></span><span className="tabular">{formatHuf(b2b ? i.line.lineNet - i.line.discountNet : i.line.lineNet - i.line.discountNet + i.line.vatAmount)}</span></li>
            ))}
          </ul>
          <div className="border-t border-line pt-4"><OrderSummary totals={priced.totals} b2b={b2b} /></div>
        </aside>
      </div>
    </div>
  );
}
