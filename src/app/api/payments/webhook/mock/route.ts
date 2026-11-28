import { NextResponse } from "next/server";
import { getPaymentProvider } from "@/integrations/payment";
import { handlePaymentEvent } from "@/server/services/checkout";
import { IS_DEMO_ENV } from "@/config/brand";

/** Mock szolgáltató webhook végpontja (HMAC-SHA256 aláírás: x-mock-signature). */
export async function POST(req: Request) {
  if (!IS_DEMO_ENV) return NextResponse.json({ ok: false }, { status: 404 });
  const body = await req.text();
  try {
    const ev = await getPaymentProvider().parseWebhook(body, req.headers.get("x-mock-signature"));
    const r = await handlePaymentEvent(ev.providerRef, ev.status, ev.raw);
    return NextResponse.json({ ok: true, order: r.order.number, changed: r.changed });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "hiba" }, { status: 400 });
  }
}
