import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock } from "lucide-react";
import { db } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { hasPerm } from "@/server/auth/guards";
import { orderAccessToken, syncPaymentState } from "@/server/services/checkout";
import { log } from "@/server/log";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/domain/orders/status";
import { Notice } from "@/components/ui/notice";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { RetryPayment } from "@/components/shop/payment-buttons";
import { formatDate, formatHuf } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rendelés", robots: { index: false } };

const loadOrder = (number: string) => db.order.findUnique({ where: { number }, include: { items: true, payments: { orderBy: { createdAt: "desc" } }, invoices: true, shipments: true } });

export default async function OrderPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ t?: string; fizetes?: string; paymentId?: string }> }) {
  const { number } = await params;
  const { t, paymentId } = await searchParams;
  let { fizetes } = await searchParams;
  let order = await loadOrder(number);
  if (!order) notFound();
  const user = await getCurrentUser();
  const allowed = (t && t === orderAccessToken(order.id)) || (user && order.userId === user.id) || hasPerm(user, "orders:read");
  if (!allowed) notFound();
  // visszatérés a szolgáltató fizetőoldaláról: az állapotot szerveroldalon lekérdezzük (a visszahívás késhet)
  const last = order.payments[0];
  if (paymentId && order.status === "PENDING_PAYMENT" && last && last.provider !== "mock" && last.providerRef === paymentId) {
    try {
      const r = await syncPaymentState(paymentId);
      if (r.synced) fizetes = r.status === "SUCCEEDED" ? "succeeded" : r.status === "PENDING" ? "pending" : "failed";
      order = (await loadOrder(number))!;
    } catch (e) {
      log.warn("payment return sync failed", { order: number, error: e instanceof Error ? e.message : String(e) });
      fizetes = "pending";
    }
  }
  const testPay = order.payments[0]?.isTest ?? true;
  const status = order.status as OrderStatus;
  const method = await db.shippingMethod.findUnique({ where: { code: order.shippingMethodCode } });
  return (
    <div className="container-page max-w-3xl py-12">
      {fizetes === "succeeded" && <Notice kind="success" title={testPay ? "Sikeres (teszt) fizetés" : "Sikeres fizetés"}>{testPay ? "Köszönjük! A visszaigazolást a demó postafiókba rögzítettük." : "Köszönjük! A visszaigazolást e-mailben is elküldjük."}</Notice>}
      {fizetes === "pending" && <Notice kind="info" title="A fizetés feldolgozás alatt">A fizetési szolgáltató még nem igazolta a fizetést. Néhány perc múlva frissítse az oldalt.</Notice>}
      {fizetes === "failed" && <Notice kind="error" title={testPay ? "A (teszt) fizetés sikertelen" : "A fizetés nem sikerült"}>Próbálja újra, vagy válasszon másik fizetési módot.</Notice>}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {["PAID", "PROCESSING", "READY_TO_SHIP", "SHIPPED", "DELIVERED", "COMPLETED"].includes(status) ? <CheckCircle2 className="size-7 text-moss" aria-hidden /> : <Clock className="size-7 text-amber" aria-hidden />}
        <h1 className="text-3xl">Rendelés {order.number}</h1>
        <Badge tone={status === "CANCELLED" ? "danger" : "oak"}>{ORDER_STATUS_LABEL[status]}</Badge>
        {order.isTest && <Badge tone="demo">TESZT rendelés</Badge>}
      </div>
      <p className="mt-2 text-sm text-muted">Leadva: {formatDate(order.placedAt, true)} · {order.email}</p>

      {status === "AWAITING_SHIPPING_QUOTE" && <Notice className="mt-6" kind="info" title="Egyedi fuvardíjra vár">A küldemény mérete miatt egyedi fuvardíjat adunk. E-mailben értesítjük; fizetni csak ezután kell.</Notice>}
      {status === "PENDING_PAYMENT" && order.paymentMethod === "mock_card" && t && <div className="mt-6 flex items-center justify-between gap-4 rounded-[var(--radius-lg)] border border-line bg-white/70 p-4"><p className="text-sm">A rendelés fizetésre vár.</p><RetryPayment number={order.number} token={t} /></div>}
      {status === "AWAITING_TRANSFER" && <Notice className="mt-6" kind="info">Átutalásos fizetés – a díjbekérőt/számlát külön küldjük (TESZT).</Notice>}

      <section className="mt-8 rounded-[var(--radius-xl)] border border-line bg-white/70 p-6">
        <h2 className="text-xl">Tételek</h2>
        <ul className="mt-4 divide-y divide-line text-sm">
          {order.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-4 py-2.5"><span>{i.quantity} × {i.name}<span className="block text-xs text-muted">{i.sku}</span></span><span className="tabular">{formatHuf(i.lineNet + Math.round(i.lineNet * i.vatRate / 100))}</span></li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm tabular">
          {order.discountNet > 0 && <div className="flex justify-between text-moss"><dt>Kedvezmény ({order.couponCode})</dt><dd>−{formatHuf(order.discountNet)} nettó</dd></div>}
          <div className="flex justify-between"><dt className="text-muted">Szállítás ({method?.name ?? order.shippingMethodCode})</dt><dd>{order.shippingNet === null ? "egyedi ajánlat" : formatHuf(order.shippingNet + Math.round(order.shippingNet * 0.27))}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">ÁFA</dt><dd>{formatHuf(order.vatAmount)}</dd></div>
          <div className="flex justify-between text-base font-medium"><dt>Végösszeg</dt><dd>{order.totalGross === null ? "fuvardíj után" : formatHuf(order.totalGross)}</dd></div>
        </dl>
      </section>
      {(order.invoices.length > 0 || order.shipments.length > 0) && (
        <section className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          {order.invoices.map((inv) => <div key={inv.id} className="rounded-[var(--radius-lg)] border border-line bg-white/60 p-4">Számla: <strong>{inv.number}</strong>{inv.isTest && <Badge tone="demo" className="ml-2">TESZT</Badge>}</div>)}
          {order.shipments.map((s) => <div key={s.id} className="rounded-[var(--radius-lg)] border border-line bg-white/60 p-4">Követés: <strong>{s.trackingCode ?? "–"}</strong></div>)}
        </section>
      )}
      <div className="mt-8 flex gap-3"><ButtonLink href="/termekek" variant="outline">Vásárlás folytatása</ButtonLink>{user && <ButtonLink href="/fiokom" variant="ghost">Fiókom</ButtonLink>}</div>
    </div>
  );
}
