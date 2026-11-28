/**
 * Árazási motor – tiszta függvények, egész forintban (HUF), NETTÓ alapon.
 *
 * Szabályok (szándékosan NEM halmozódók, kiszámíthatók):
 *  1. Listaár (variáns nettó ára)
 *  2. B2B: partneri árlista tételes ára > kategória-kedvezmény > alap-kedvezmény
 *  3. Mennyiségi lépcső (audience: ALL vagy B2B)
 *  -> a vevőre nézve legkedvezőbb egységár érvényes (2. vagy 3., nem együtt)
 *  4. Kupon a kosár szintjén, a jogosult tételekre arányosan elosztva
 *  5. ÁFA tételenként kerekítve, majd szállítás + szállítási ÁFA
 */

export type CustomerType = "B2C" | "B2B";

export interface VolumeTierInput {
  minQty: number;
  discountPct: number;
  audience: "ALL" | "B2B";
}

export interface PriceListInput {
  defaultDiscountPct: number;
  categoryDiscounts?: Record<string, number> | null;
  entries: Record<string, number>; // variantId -> priceNet
}

export interface PricingContext {
  customerType: CustomerType;
  priceList?: PriceListInput | null;
}

export interface PriceLineInput {
  variantId: string;
  categoryId: string;
  quantity: number;
  listPriceNet: number;
  vatRate: number;
  volumeTiers?: VolumeTierInput[];
}

export type PriceRule = "list" | "pricelist_entry" | "pricelist_category" | "pricelist_default" | "volume";

export interface ResolvedLine extends PriceLineInput {
  unitPriceNet: number;
  rule: PriceRule;
  discountPct: number;
  lineNet: number;
}

export function pct(value: number, percent: number): number {
  return Math.round((value * percent) / 100);
}

export function resolveUnitPrice(line: PriceLineInput, ctx: PricingContext): ResolvedLine {
  if (!Number.isInteger(line.quantity) || line.quantity <= 0) throw new Error("A mennyiség pozitív egész kell legyen.");
  const candidates: Array<{ price: number; rule: PriceRule }> = [{ price: line.listPriceNet, rule: "list" }];

  if (ctx.customerType === "B2B" && ctx.priceList) {
    const pl = ctx.priceList;
    const entry = pl.entries[line.variantId];
    if (entry !== undefined) candidates.push({ price: entry, rule: "pricelist_entry" });
    else {
      const catPct = pl.categoryDiscounts?.[line.categoryId];
      if (catPct !== undefined && catPct > 0)
        candidates.push({ price: line.listPriceNet - pct(line.listPriceNet, catPct), rule: "pricelist_category" });
      else if (pl.defaultDiscountPct > 0)
        candidates.push({ price: line.listPriceNet - pct(line.listPriceNet, pl.defaultDiscountPct), rule: "pricelist_default" });
    }
  }

  const tier = (line.volumeTiers ?? [])
    .filter((t) => t.minQty <= line.quantity && (t.audience === "ALL" || (t.audience === "B2B" && ctx.customerType === "B2B")))
    .sort((a, b) => b.discountPct - a.discountPct)[0];
  if (tier) candidates.push({ price: line.listPriceNet - pct(line.listPriceNet, tier.discountPct), rule: "volume" });

  // legkedvezőbb; egyezésnél a listában előrébb álló (stabil)
  const best = candidates.reduce((a, b) => (b.price < a.price ? b : a));
  const unit = Math.max(0, best.price);
  return {
    ...line,
    unitPriceNet: unit,
    rule: best.rule,
    discountPct: line.listPriceNet > 0 ? Math.round(((line.listPriceNet - unit) / line.listPriceNet) * 1000) / 10 : 0,
    lineNet: unit * line.quantity,
  };
}

// ---------------------------------------------------------------- Kupon

export interface CouponInput {
  code: string;
  type: "PERCENT" | "FIXED" | "FREE_SHIPPING";
  value: number;
  minOrderNet?: number | null;
  maxUses?: number | null;
  usedCount: number;
  perUserLimit?: number | null;
  userUsedCount?: number;
  validFrom?: Date | null;
  validUntil?: Date | null;
  categoryIds: string[];
  b2cOnly: boolean;
  isActive: boolean;
}

export type CouponCheck =
  | { ok: true; eligibleNet: number }
  | { ok: false; reason: string };

export function checkCoupon(coupon: CouponInput, lines: ResolvedLine[], ctx: PricingContext, now: Date): CouponCheck {
  if (!coupon.isActive) return { ok: false, reason: "A kupon nem aktív." };
  if (coupon.validFrom && now < coupon.validFrom) return { ok: false, reason: "A kupon még nem érvényes." };
  if (coupon.validUntil && now > coupon.validUntil) return { ok: false, reason: "A kupon lejárt." };
  if (coupon.maxUses !== null && coupon.maxUses !== undefined && coupon.usedCount >= coupon.maxUses)
    return { ok: false, reason: "A kupon felhasználási kerete elfogyott." };
  if (coupon.perUserLimit && (coupon.userUsedCount ?? 0) >= coupon.perUserLimit)
    return { ok: false, reason: "Ezt a kupont már felhasználta." };
  if (coupon.b2cOnly && ctx.customerType === "B2B")
    return { ok: false, reason: "A kupon partneri árakkal nem vonható össze." };
  const eligible = lines.filter((l) => coupon.categoryIds.length === 0 || coupon.categoryIds.includes(l.categoryId));
  const eligibleNet = eligible.reduce((s, l) => s + l.lineNet, 0);
  if (eligibleNet <= 0) return { ok: false, reason: "A kosárban nincs a kuponra jogosult termék." };
  const totalNet = lines.reduce((s, l) => s + l.lineNet, 0);
  if (coupon.minOrderNet && totalNet < coupon.minOrderNet)
    return { ok: false, reason: `A kupon ${coupon.minOrderNet.toLocaleString("hu-HU")} Ft nettó rendelési érték felett használható.` };
  return { ok: true, eligibleNet };
}

/** Kedvezmény elosztása a jogosult tételekre a legnagyobb maradék módszerrel (összeg pontos marad). */
export function allocateDiscount(lines: ResolvedLine[], eligibleIds: Set<string>, discount: number): number[] {
  const elig = lines.map((l, i) => ({ i, net: eligibleIds.has(l.variantId) ? l.lineNet : 0 }));
  const total = elig.reduce((s, e) => s + e.net, 0);
  const alloc = lines.map(() => 0);
  if (total <= 0 || discount <= 0) return alloc;
  const d = Math.min(discount, total);
  const raw = elig.map((e) => ({ i: e.i, exact: (e.net / total) * d }));
  let assigned = 0;
  for (const r of raw) {
    alloc[r.i] = Math.floor(r.exact);
    assigned += alloc[r.i];
  }
  const rest = raw
    .map((r) => ({ i: r.i, frac: r.exact - Math.floor(r.exact) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; k < d - assigned; k++) alloc[rest[k % rest.length].i] += 1;
  return alloc;
}

// ---------------------------------------------------------------- Kosár összesítés

export interface TotalsInput {
  lines: PriceLineInput[];
  ctx: PricingContext;
  coupon?: CouponInput | null;
  /** null = szállítási díj egyedi ajánlatra vár */
  shippingNet: number | null;
  shippingVatRate?: number;
  now?: Date;
}

export interface Totals {
  lines: Array<ResolvedLine & { discountNet: number; vatAmount: number }>;
  itemsNet: number;
  discountNet: number;
  coupon: { code: string; applied: boolean; reason?: string } | null;
  shippingNet: number | null;
  shippingVat: number;
  vatAmount: number;
  totalNet: number | null;
  totalGross: number | null;
  /** szállítás nélküli bruttó (ha a szállítás még nem ismert) */
  itemsGross: number;
}

export function calculateTotals(input: TotalsInput): Totals {
  const now = input.now ?? new Date();
  const resolved = input.lines.map((l) => resolveUnitPrice(l, input.ctx));
  const itemsNet = resolved.reduce((s, l) => s + l.lineNet, 0);

  let discounts = resolved.map(() => 0);
  let couponState: Totals["coupon"] = null;
  let shippingNet = input.shippingNet;

  if (input.coupon) {
    const check = checkCoupon(input.coupon, resolved, input.ctx, now);
    if (!check.ok) couponState = { code: input.coupon.code, applied: false, reason: check.reason };
    else {
      const eligibleIds = new Set(
        resolved.filter((l) => input.coupon!.categoryIds.length === 0 || input.coupon!.categoryIds.includes(l.categoryId)).map((l) => l.variantId),
      );
      if (input.coupon.type === "FREE_SHIPPING") {
        if (shippingNet !== null) shippingNet = 0;
        couponState = { code: input.coupon.code, applied: true };
      } else {
        const amount =
          input.coupon.type === "PERCENT"
            ? pct(check.eligibleNet, Math.min(100, Math.max(0, input.coupon.value)))
            : Math.min(check.eligibleNet, Math.max(0, input.coupon.value));
        discounts = allocateDiscount(resolved, eligibleIds, amount);
        couponState = { code: input.coupon.code, applied: true };
      }
    }
  }

  const lines = resolved.map((l, i) => {
    const net = l.lineNet - discounts[i];
    return { ...l, discountNet: discounts[i], vatAmount: pct(net, l.vatRate) };
  });
  const discountNet = discounts.reduce((a, b) => a + b, 0);
  const itemsVat = lines.reduce((s, l) => s + l.vatAmount, 0);
  const shippingVat = shippingNet === null ? 0 : pct(shippingNet, input.shippingVatRate ?? 27);
  const vatAmount = itemsVat + shippingVat;
  const itemsAfterDiscount = itemsNet - discountNet;
  const totalNet = shippingNet === null ? null : itemsAfterDiscount + shippingNet;
  return {
    lines,
    itemsNet,
    discountNet,
    coupon: couponState,
    shippingNet,
    shippingVat,
    vatAmount,
    totalNet,
    totalGross: totalNet === null ? null : totalNet + vatAmount,
    itemsGross: itemsAfterDiscount + itemsVat,
  };
}

export function gross(net: number, vatRate = 27): number {
  return net + pct(net, vatRate);
}

export function formatHuf(value: number | null | undefined): string {
  if (value === null || value === undefined) return "–";
  return `${value.toLocaleString("hu-HU").replace(/ /g, " ")} Ft`;
}

/**
 * Bruttó célárhoz tartozó nettó ár (a rendszer nettót tárol, a bruttót tételenként
 * kerekítve számolja). Visszaadja azt a nettót, amelyből PONTOSAN a kért bruttó jön ki;
 * ha ilyen nincs (a kerekítés miatt nem minden bruttó érhető el), a legközelebbit és a
 * ténylegesen adódó bruttót.
 */
export function netForGross(targetGross: number, vatRate = 27): { net: number; gross: number; exact: boolean } {
  const approx = Math.round(targetGross / (1 + vatRate / 100));
  let best = { net: approx, gross: gross(approx, vatRate) };
  for (let n = approx - 2; n <= approx + 2; n++) {
    if (n < 0) continue;
    const g = gross(n, vatRate);
    if (g === targetGross) return { net: n, gross: g, exact: true };
    if (Math.abs(g - targetGross) < Math.abs(best.gross - targetGross)) best = { net: n, gross: g };
  }
  return { ...best, exact: false };
}
