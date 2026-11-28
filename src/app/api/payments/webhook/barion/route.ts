import { NextResponse } from "next/server";
import { getPaymentProvider } from "@/integrations/payment";
import { barionCallbackPaymentId } from "@/integrations/payment/barion";
import { handlePaymentEvent } from "@/server/services/checkout";
import { db } from "@/server/db";
import { log } from "@/server/log";

/**
 * Barion visszahívás (callback). A Barion csak a fizetés azonosítóját küldi, aláírás nélkül – ezért:
 * - csak akkor aktív, ha a beállított szolgáltató a Barion (különben 404);
 * - ismeretlen azonosítóra 404, és NINCS kimenő hívás (a végpont nem használható a Barion-API
 *   tetszőleges lekérdezésére);
 * - az állapotot a saját POSKey-jel kérdezzük le, és az összeget a rögzített fizetéshez hasonlítjuk;
 * - átmeneti hibánál 502 – a Barion ilyenkor újrapróbálja a visszahívást.
 */
export async function POST(req: Request) {
  if ((process.env.PAYMENT_PROVIDER || "mock") !== "barion") return NextResponse.json({ ok: false }, { status: 404 });
  const body = (await req.text()).slice(0, 4096);
  const paymentId = barionCallbackPaymentId(body, req.headers.get("content-type"));
  if (!paymentId) return NextResponse.json({ ok: false, error: "PaymentId hiányzik" }, { status: 400 });
  const payment = await db.payment.findUnique({ where: { providerRef: paymentId }, select: { provider: true } });
  if (!payment || payment.provider !== "barion") return NextResponse.json({ ok: false }, { status: 404 });
  try {
    const provider = getPaymentProvider();
    const ev = await provider.fetchState!(paymentId);
    const r = await handlePaymentEvent(ev.providerRef, ev.status, ev.raw, ev.reported);
    return NextResponse.json({ ok: true, changed: r.changed });
  } catch (e) {
    log.warn("barion callback failed", { error: e instanceof Error ? e.message : String(e) });
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
