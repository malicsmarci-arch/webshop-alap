import "server-only";
import type { PricingContext } from "@/domain/pricing/pricing";
import { partnerContextOf } from "../auth/guards";
import type { SessionUser } from "../auth/session";
import { db } from "../db";

/** Árazási kontextus: csak jóváhagyott partner kap partneri árlistát. */
export async function pricingContextFor(user: SessionUser | null): Promise<PricingContext & { businessAccountId: string | null }> {
  const pc = partnerContextOf(user);
  if (!pc) return { customerType: "B2C", priceList: null, businessAccountId: null };
  if (!pc.priceListId) return { customerType: "B2B", priceList: null, businessAccountId: pc.businessAccountId };
  const pl = await db.priceList.findUnique({ where: { id: pc.priceListId }, include: { entries: true } });
  if (!pl) return { customerType: "B2B", priceList: null, businessAccountId: pc.businessAccountId };
  return {
    customerType: "B2B",
    businessAccountId: pc.businessAccountId,
    priceList: {
      defaultDiscountPct: pl.defaultDiscountPct,
      categoryDiscounts: (pl.categoryDiscounts as Record<string, number> | null) ?? null,
      entries: Object.fromEntries(pl.entries.map((e) => [e.variantId, e.priceNet])),
    },
  };
}
