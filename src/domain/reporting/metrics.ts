/**
 * Vezetői mutatók – tiszta számítások (a lekérdezés a szolgáltatás dolga).
 */
import type { OrderStatus } from "../orders/status";

/** Árbevételnek számító rendelési állapotok: fizetve és az azt követő teljesítési állapotok. */
export const REVENUE_STATUSES: OrderStatus[] = ["PAID", "PROCESSING", "READY_TO_SHIP", "SHIPPED", "DELIVERED", "COMPLETED"];

export const SHOP_FUNNEL = ["product_view", "add_to_cart", "begin_checkout", "purchase"] as const;

export const FUNNEL_LABEL: Record<string, string> = {
  product_view: "Termékmegtekintés",
  add_to_cart: "Kosárba tétel",
  begin_checkout: "Pénztár indítása",
  purchase: "Vásárlás",
};

export interface FunnelStep {
  name: string;
  label: string;
  count: number;
  /** az előző lépéshez képest (%) – az első lépésnél null */
  fromPrevPct: number | null;
  /** az első lépéshez képest (%) */
  fromStartPct: number | null;
}

const pctOf = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export function funnel(steps: readonly string[], counts: Record<string, number>): FunnelStep[] {
  const first = counts[steps[0]] ?? 0;
  return steps.map((name, i) => {
    const count = counts[name] ?? 0;
    const prev = i > 0 ? (counts[steps[i - 1]] ?? 0) : null;
    return { name, label: FUNNEL_LABEL[name] ?? name, count, fromPrevPct: prev === null ? null : pctOf(count, prev), fromStartPct: i === 0 ? (first > 0 ? 100 : null) : pctOf(count, first) };
  });
}

export interface MarginInput {
  /** tételek nettó értéke, ahol ismert a bekerülési ár */
  revenueWithCostNet: number;
  /** bekerülési érték (unitCostNet × mennyiség) ugyanezekre a tételekre */
  costNet: number;
  /** tételek nettó értéke bekerülési ár nélkül */
  revenueWithoutCostNet: number;
  linesWithCost: number;
  linesWithoutCost: number;
}

export interface MarginResult {
  /** null = nincs bekerülési adat → "n/a" */
  marginNet: number | null;
  marginPct: number | null;
  /** a fedezetszámításba bevont árbevétel aránya (%) */
  coveragePct: number | null;
  partial: boolean;
}

export function grossMargin(m: MarginInput): MarginResult {
  if (m.linesWithCost === 0 || m.revenueWithCostNet <= 0) return { marginNet: null, marginPct: null, coveragePct: m.linesWithoutCost > 0 ? 0 : null, partial: false };
  const marginNet = m.revenueWithCostNet - m.costNet;
  const total = m.revenueWithCostNet + m.revenueWithoutCostNet;
  return {
    marginNet,
    marginPct: Math.round((marginNet / m.revenueWithCostNet) * 1000) / 10,
    coveragePct: total > 0 ? Math.round((m.revenueWithCostNet / total) * 1000) / 10 : null,
    partial: m.linesWithoutCost > 0,
  };
}

/** Rendelés nettó árbevétele: tételek − kedvezmény + szállítás (ha ismert). */
export function orderNetRevenue(o: { itemsNet: number; discountNet: number; shippingNet: number | null }): number {
  return o.itemsNet - o.discountNet + (o.shippingNet ?? 0);
}

/** Alacsony készlet: elérhető (onHand − reserved) ≤ újrarendelési pont. */
export function isLowStock(i: { onHand: number; reserved: number; reorderPoint: number | null }): boolean {
  return i.reorderPoint !== null && i.onHand - i.reserved <= i.reorderPoint;
}

export const PERIODS = { "30": 30, "90": 90, "365": 365, osszes: null } as const;
export type PeriodKey = keyof typeof PERIODS;

export function periodStart(key: string | undefined, now: Date): { key: PeriodKey; since: Date | null } {
  const k = (key && key in PERIODS ? key : "90") as PeriodKey;
  const d = PERIODS[k];
  return { key: k, since: d === null ? null : new Date(now.getTime() - d * 86_400_000) };
}
