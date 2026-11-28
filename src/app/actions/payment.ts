"use server";
import { redirect } from "next/navigation";
import { mockSignature } from "@/integrations/payment/mock";
import { getPaymentProvider } from "@/integrations/payment";
import { handlePaymentEvent, orderAccessToken, startPayment } from "@/server/services/checkout";
import { db } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { IS_DEMO_ENV } from "@/config/brand";
import { UserError, toErrorResult, type ActionResult } from "@/server/errors";

/**
 * A mock fizetési oldal gombjai: a valódi szolgáltatókhoz hasonlóan aláírt
 * webhook-üzenetet állítunk elő, és ugyanazon az ellenőrző úton dolgozzuk fel.
 */
export async function simulatePaymentAction(ref: string, outcome: "SUCCEEDED" | "FAILED" | "CANCELLED"): Promise<ActionResult> {
  let target = "/";
  try {
    if (!IS_DEMO_ENV) throw new UserError("A szimulált fizetés éles környezetben nem érhető el.");
    const body = JSON.stringify({ providerRef: ref, status: outcome });
    const ev = await getPaymentProvider().parseWebhook(body, mockSignature(body));
    const { order } = await handlePaymentEvent(ev.providerRef, ev.status, ev.raw);
    target = `/rendeles/${order.number}?t=${encodeURIComponent(orderAccessToken(order.id))}&fizetes=${outcome.toLowerCase()}`;
  } catch (e) {
    return toErrorResult(e);
  }
  redirect(target);
}

export async function retryPaymentAction(orderNumber: string, token: string): Promise<ActionResult> {
  let url = "/";
  try {
    const order = await db.order.findUnique({ where: { number: orderNumber } });
    const user = await getCurrentUser();
    if (!order || (orderAccessToken(order.id) !== token && order.userId !== user?.id)) throw new UserError("A rendelés nem található.");
    url = (await startPayment(order.id)).redirectUrl;
  } catch (e) {
    return toErrorResult(e);
  }
  redirect(url);
}
