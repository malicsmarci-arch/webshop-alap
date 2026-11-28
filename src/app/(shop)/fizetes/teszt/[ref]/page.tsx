import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { db } from "@/server/db";
import { MockPaymentButtons } from "@/components/shop/payment-buttons";
import { formatHuf } from "@/lib/format";
import { IS_DEMO_ENV } from "@/config/brand";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Teszt fizetés", robots: { index: false } };

export default async function MockPaymentPage({ params }: { params: Promise<{ ref: string }> }) {
  if (!IS_DEMO_ENV) notFound(); // éles módban a mock fizetési oldal nem létezik
  const ref = decodeURIComponent((await params).ref);
  const payment = await db.payment.findUnique({ where: { providerRef: ref }, include: { order: true } });
  if (!payment || payment.provider !== "mock") notFound();
  return (
    <div className="container-page max-w-md py-16">
      <div className="rounded-[var(--radius-xl)] border-2 border-dashed border-amber/40 bg-white p-8 shadow-[var(--shadow-soft)]">
        <div className="flex items-center gap-2 text-amber"><FlaskConical className="size-5" aria-hidden /><p className="text-sm font-semibold tracking-wide uppercase">Mock fizetési szolgáltató</p></div>
        <h1 className="mt-4 text-3xl">Teszt fizetés</h1>
        <p className="mt-2 text-sm text-muted">Ez NEM valódi fizetési oldal. Kártyaadatot nem kérünk és nem tárolunk; pénzmozgás nem történik.</p>
        <dl className="my-6 space-y-2 text-sm tabular">
          <div className="flex justify-between"><dt className="text-muted">Rendelés</dt><dd>{payment.order.number}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Összeg</dt><dd className="text-xl">{formatHuf(payment.amountGross)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Tranzakció</dt><dd className="text-xs">{payment.providerRef}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Állapot</dt><dd>{payment.status}</dd></div>
        </dl>
        {payment.status === "PENDING" ? <MockPaymentButtons refId={ref} /> : <p className="text-sm">Ez a tranzakció már lezárult.</p>}
      </div>
    </div>
  );
}
