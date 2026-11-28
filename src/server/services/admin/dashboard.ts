import "server-only";
import { Prisma } from "@prisma/client";
import { funnel, grossMargin, REVENUE_STATUSES, SHOP_FUNNEL } from "@/domain/reporting/metrics";
import { db } from "../../db";

/**
 * Vezetői dashboard – kizárólag aggregáló lekérdezések (groupBy / SQL SUM),
 * soronkénti betöltés nélkül. Minden adat fejlesztői DEMÓ / TESZT adat.
 */
export async function getDashboard(since: Date | null) {
  const placed = since ? { placedAt: { gte: since } } : {};
  const sinceSql = since ?? new Date(0);
  const revenueStatuses = REVENUE_STATUSES as unknown as Prisma.EnumOrderStatusFilter["in"];

  const [byStatus, events, marginRows, lowStock, partnerRows, receiptRows, flags] = await Promise.all([
    db.order.groupBy({ by: ["status"], where: placed, _count: { _all: true }, _sum: { totalGross: true, itemsNet: true, discountNet: true, shippingNet: true } }),
    db.analyticsEvent.groupBy({ by: ["name"], where: { name: { in: [...SHOP_FUNNEL] }, ...(since ? { createdAt: { gte: since } } : {}) }, _count: { _all: true } }),
    db.$queryRaw<Array<{ with_cost_net: bigint | null; cost_net: bigint | null; without_cost_net: bigint | null; lines_with: bigint; lines_without: bigint }>>`
      SELECT
        SUM(CASE WHEN oi."unitCostNet" IS NOT NULL THEN oi."lineNet" END) AS with_cost_net,
        SUM(CASE WHEN oi."unitCostNet" IS NOT NULL THEN oi."unitCostNet"::bigint * oi."quantity" END) AS cost_net,
        SUM(CASE WHEN oi."unitCostNet" IS NULL THEN oi."lineNet" END) AS without_cost_net,
        COUNT(*) FILTER (WHERE oi."unitCostNet" IS NOT NULL) AS lines_with,
        COUNT(*) FILTER (WHERE oi."unitCostNet" IS NULL) AS lines_without
      FROM "OrderItem" oi JOIN "Order" o ON o."id" = oi."orderId"
      WHERE o."status"::text IN (${Prisma.join(REVENUE_STATUSES)}) AND o."placedAt" >= ${sinceSql}`,
    db.$queryRaw<Array<{ variantId: string; sku: string; name: string; productName: string; onHand: number; reserved: number; reorderPoint: number }>>`
      SELECT i."variantId", v."sku", v."name", p."name" AS "productName", SUM(i."onHand")::int AS "onHand", SUM(i."reserved")::int AS "reserved", SUM(i."reorderPoint")::int AS "reorderPoint"
      FROM "InventoryItem" i JOIN "ProductVariant" v ON v."id" = i."variantId" JOIN "Product" p ON p."id" = v."productId"
      WHERE i."reorderPoint" IS NOT NULL AND p."status" <> 'ARCHIVED'
      GROUP BY i."variantId", v."sku", v."name", p."name"
      HAVING SUM(i."onHand") - SUM(i."reserved") <= SUM(i."reorderPoint")
      ORDER BY (SUM(i."onHand") - SUM(i."reserved")) - SUM(i."reorderPoint") ASC
      LIMIT 12`,
    db.order.groupBy({ by: ["businessAccountId"], where: { ...placed, businessAccountId: { not: null }, status: { in: revenueStatuses } }, _count: { _all: true }, _sum: { itemsNet: true, discountNet: true, totalGross: true } }),
    db.$queryRaw<Array<{ receipts: bigint; qty: bigint | null; value: bigint | null }>>`
      SELECT COUNT(*) AS receipts, SUM("quantity") AS qty, SUM("quantity"::bigint * "unitCostNet") AS value
      FROM "StockMovement" WHERE "type" = 'RECEIPT' AND "unitCostNet" IS NOT NULL AND "createdAt" >= ${sinceSql} AND COALESCE("reference", '') <> 'NYITO-DEMO'`,
    db.order.groupBy({ by: ["isTest", "isDemo"], where: placed, _count: { _all: true } }),
  ]);

  const n = (v: bigint | number | null | undefined) => Number(v ?? 0);
  const revenueSet = new Set<string>(REVENUE_STATUSES);
  const revenue = byStatus.filter((r) => revenueSet.has(r.status)).reduce(
    (acc, r) => ({
      orders: acc.orders + r._count._all,
      gross: acc.gross + n(r._sum.totalGross),
      net: acc.net + n(r._sum.itemsNet) - n(r._sum.discountNet) + n(r._sum.shippingNet),
    }),
    { orders: 0, gross: 0, net: 0 },
  );

  const counts = Object.fromEntries(events.map((e) => [e.name, e._count._all])) as Record<string, number>;
  const m = marginRows[0];
  const margin = grossMargin({ revenueWithCostNet: n(m?.with_cost_net), costNet: n(m?.cost_net), revenueWithoutCostNet: n(m?.without_cost_net), linesWithCost: n(m?.lines_with), linesWithoutCost: n(m?.lines_without) });

  const accounts = partnerRows.length ? await db.businessAccount.findMany({ where: { id: { in: partnerRows.map((p) => p.businessAccountId!) } }, select: { id: true, companyName: true, isDemo: true, type: true } }) : [];
  const accById = new Map(accounts.map((a) => [a.id, a]));
  const partners = partnerRows
    .map((p) => ({ id: p.businessAccountId!, name: accById.get(p.businessAccountId!)?.companyName ?? "–", isDemo: accById.get(p.businessAccountId!)?.isDemo ?? false, orders: p._count._all, net: n(p._sum.itemsNet) - n(p._sum.discountNet), gross: n(p._sum.totalGross) }))
    .sort((a, b) => b.net - a.net);

  const stockIn = { receiptsInPeriod: n(receiptRows[0]?.receipts), receiptValueInPeriod: n(receiptRows[0]?.value) };

  const totalOrders = flags.reduce((s, f) => s + f._count._all, 0);
  const testOrDemo = flags.filter((f) => f.isTest || f.isDemo).reduce((s, f) => s + f._count._all, 0);

  return {
    revenue,
    ordersByStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all, gross: n(r._sum.totalGross) })).sort((a, b) => b.count - a.count),
    shopFunnel: funnel(SHOP_FUNNEL, counts),
    margin: { ...margin, revenueWithCostNet: n(m?.with_cost_net), costNet: n(m?.cost_net) },
    lowStock: lowStock.map((r) => ({ ...r, available: r.onHand - r.reserved })),
    partners,
    stockIn,
    dataFlags: { totalOrders, testOrDemo, allSynthetic: totalOrders === testOrDemo },
  };
}
