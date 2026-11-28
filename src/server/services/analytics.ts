import "server-only";
import { log } from "@/server/log";
import { db } from "../db";

/** Mérési terv eseményei (GA4-kompatibilis nevek). Lásd docs/ANALYTICS.md */
export const ANALYTICS_EVENTS = [
  "page_view", "product_view", "add_to_cart", "begin_checkout", "purchase", "purchase_placed",
  "b2b_registration",
] as const;
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

export async function trackServer(name: AnalyticsEventName, params: Record<string, unknown> = {}, userId?: string | null, sessionId?: string | null, path?: string) {
  try {
    await db.analyticsEvent.create({ data: { name, params: params as never, userId: userId ?? null, sessionId: sessionId ?? null, path, isTest: true } });
  } catch (e) {
    log.warn("analytics event not saved", { error: e });
  }
}
