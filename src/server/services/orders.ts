import "server-only";
import { canTransition, ORDER_STATUS_LABEL, type OrderStatus } from "@/domain/orders/status";
import { sendTemplated } from "@/integrations/email";
import { getCarrierProvider } from "@/integrations/carriers";
import { formatHuf, pct } from "@/domain/pricing/pricing";
import { audit } from "../audit";
import { db } from "../db";
import { NotFoundError, UserError } from "../errors";
import { consumeReserved, release } from "./inventory";

/** Admin státuszváltás, készlethatásokkal és naplózással. */
export async function changeOrderStatus(orderId: string, to: OrderStatus, actorId: string, note?: string) {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) throw new NotFoundError();
  const from = order.status as OrderStatus;
  if (!canTransition(from, to)) throw new UserError(`Nem engedélyezett átmenet: ${ORDER_STATUS_LABEL[from]} → ${ORDER_STATUS_LABEL[to]}`);
  if ((to === "PENDING_PAYMENT" || to === "AWAITING_TRANSFER") && order.totalGross === null) throw new UserError("Előbb adja meg a szállítási díjat.");

  await db.$transaction(async (tx) => {
    const ref = `ORDER:${order.number}`;
    const reservations = await tx.stockMovement.groupBy({ by: ["variantId"], where: { reference: ref, type: { in: ["RESERVATION", "RELEASE", "SALE"] } }, _sum: { quantity: true } });
    const reservedOf = (variantId: string) => {
      const r = reservations.find((x) => x.variantId === variantId)?._sum.quantity ?? 0;
      return Math.max(0, r);
    };
    if (to === "CANCELLED") for (const it of order.items) await release(tx, it.variantId, reservedOf(it.variantId), ref);
    if ((to === "SHIPPED" || to === "DELIVERED") && from !== "SHIPPED")
      for (const it of order.items) await consumeReserved(tx, it.variantId, Math.min(it.quantity, reservedOf(it.variantId)), ref);
    if (to === "SHIPPED" || (to === "DELIVERED" && from === "READY_TO_SHIP")) {
      const method = await tx.shippingMethod.findUnique({ where: { code: order.shippingMethodCode } });
      if (method && method.kind !== "PICKUP") {
        const c = await getCarrierProvider().createShipment({ orderNumber: order.number, methodCode: method.code, packages: [] });
        await tx.shipment.create({ data: { orderId, methodId: method.id, status: to === "DELIVERED" ? "DELIVERED" : "HANDED_OVER", trackingCode: c.trackingCode, deliveredAt: to === "DELIVERED" ? new Date() : null } });
      }
    }
    await tx.order.update({ where: { id: orderId }, data: { status: to } });
    await tx.orderEvent.create({ data: { orderId, type: "status_change", message: `${ORDER_STATUS_LABEL[from]} → ${ORDER_STATUS_LABEL[to]}${note ? ` (${note})` : ""}`, actorId } });
    await audit({ actorId, action: "order.status", entityType: "Order", entityId: orderId, before: { status: from }, after: { status: to } }, tx);
  });

  await sendTemplated(order.email, "order_status", `Rendelés állapota: ${ORDER_STATUS_LABEL[to]}`, [`A(z) ${order.number} rendelés új állapota: ${ORDER_STATUS_LABEL[to]}.`], { relatedType: "order", relatedId: orderId });
}

/** Egyedi fuvardíj megadása – a rendelés ezután fizethetővé válik. */
export async function setShippingQuote(orderId: string, shippingNet: number, actorId: string, note?: string) {
  if (!Number.isInteger(shippingNet) || shippingNet < 0) throw new UserError("Érvénytelen fuvardíj.");
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) throw new NotFoundError();
  if (order.status !== "AWAITING_SHIPPING_QUOTE") throw new UserError("A rendelés nem fuvardíj-ajánlatra vár.");
  const itemsAfter = order.itemsNet - order.discountNet;
  const itemsVat = order.items.reduce((s, i) => s + pct(i.lineNet, i.vatRate), 0);
  const shippingVat = pct(shippingNet, 27);
  const totalGross = itemsAfter + itemsVat + shippingNet + shippingVat;
  const next = order.paymentMethod === "bank_transfer" ? "AWAITING_TRANSFER" : "PENDING_PAYMENT";
  await db.$transaction(async (tx) => {
    await tx.order.update({ where: { id: orderId }, data: { shippingNet, shippingQuoteNote: note, vatAmount: itemsVat + shippingVat, totalGross, status: next } });
    await tx.orderEvent.create({ data: { orderId, type: "status_change", message: `Egyedi fuvardíj: ${formatHuf(shippingNet)} nettó → ${ORDER_STATUS_LABEL[next]}`, actorId } });
    await audit({ actorId, action: "order.shipping_quote", entityType: "Order", entityId: orderId, after: { shippingNet, totalGross } }, tx);
  });
  await sendTemplated(order.email, "shipping_quote", `Fuvardíj-ajánlat: ${order.number}`, [`A rendelés egyedi fuvardíja: ${formatHuf(shippingNet)} + ÁFA.`, `Fizetendő végösszeg: ${formatHuf(totalGross)}.`], { relatedType: "order", relatedId: orderId });
}
