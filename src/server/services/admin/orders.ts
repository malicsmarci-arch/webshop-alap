import "server-only";
import type { OrderStatus, Prisma, ShipmentStatus } from "@prisma/client";
import { ORDER_TRANSITIONS, type OrderStatus as DomainOrderStatus } from "@/domain/orders/status";
import { InvoiceMismatchError } from "@/domain/invoicing/lines";
import { issueOrderInvoice } from "../invoicing";
import { retryOrderJobs } from "../outbox";
import { audit } from "../../audit";
import { db } from "../../db";
import { NotFoundError, UserError } from "../../errors";
import { dateRange, paged, PAGE_SIZE } from "./util";

export interface OrderFilters {
  status?: string;
  type?: string; // B2C | B2B
  q?: string;
  from?: string;
  to?: string;
  page?: number;
}

const ORDER_STATUSES = Object.keys(ORDER_TRANSITIONS) as OrderStatus[];

export async function listOrders(f: OrderFilters) {
  const page = f.page ?? 1;
  const q = f.q?.trim();
  const where: Prisma.OrderWhereInput = {
    ...(f.status && ORDER_STATUSES.includes(f.status as OrderStatus) ? { status: f.status as OrderStatus } : {}),
    ...(f.type === "B2C" || f.type === "B2B" ? { customerType: f.type } : {}),
    ...(q ? { OR: [{ number: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { customerName: { contains: q, mode: "insensitive" } }] } : {}),
    ...(dateRange(f.from, f.to) ? { placedAt: dateRange(f.from, f.to) } : {}),
  };
  const [rows, total, byStatus] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { placedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, number: true, status: true, customerType: true, customerName: true, email: true, totalGross: true, itemsNet: true, placedAt: true, isTest: true, isDemo: true, shippingMethodCode: true, businessAccount: { select: { companyName: true } }, _count: { select: { items: true } } },
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  return { ...paged(rows, total, page), byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])) as Partial<Record<OrderStatus, number>> };
}

export async function getOrderDetail(id: string) {
  const order = await db.order.findUnique({
    where: { id },
    include: {
      items: { orderBy: { id: "asc" }, include: { variant: { select: { product: { select: { id: true, name: true } } } } } },
      payments: { orderBy: { createdAt: "asc" } },
      shipments: { orderBy: { createdAt: "asc" }, include: { method: { select: { name: true, code: true } } } },
      invoices: { orderBy: { createdAt: "asc" } },
      events: { orderBy: { createdAt: "asc" } },
      returns: { orderBy: { createdAt: "asc" }, select: { id: true, number: true, type: true, status: true } },
      redemption: { include: { coupon: { select: { code: true } } } },
      user: { select: { id: true, name: true, email: true, kind: true } },
      businessAccount: { select: { id: true, companyName: true, paymentTermsDays: true } },
    },
  });
  if (!order) throw new NotFoundError("A rendelés nem található.");
  const actorIds = [...new Set(order.events.map((e) => e.actorId).filter((x): x is string => !!x))];
  const actors = actorIds.length ? await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } }) : [];
  const method = await db.shippingMethod.findUnique({ where: { code: order.shippingMethodCode }, select: { name: true, kind: true } });
  const jobs = await db.outboxJob.findMany({ where: { orderId: id }, orderBy: { createdAt: "asc" }, select: { id: true, kind: true, status: true, attempts: true, lastError: true, runAfter: true } });
  return { order, jobs, actorNames: Object.fromEntries(actors.map((a) => [a.id, a.name])) as Record<string, string>, method, margin: orderMargin(order.items), allowedTransitions: ORDER_TRANSITIONS[order.status as DomainOrderStatus] ?? [] };
}

/** Fedezet: (eladási egységár − bekerülési egységár) × mennyiség, csak ahol ismert a bekerülési ár. */
export function orderMargin(items: Array<{ lineNet: number; quantity: number; unitCostNet: number | null }>) {
  const known = items.filter((i) => i.unitCostNet !== null);
  const revenue = known.reduce((s, i) => s + i.lineNet, 0);
  const cost = known.reduce((s, i) => s + (i.unitCostNet ?? 0) * i.quantity, 0);
  return { revenue, cost, margin: revenue - cost, marginPct: revenue > 0 ? Math.round(((revenue - cost) / revenue) * 1000) / 10 : null, complete: known.length === items.length, knownLines: known.length };
}

export async function updateInternalNote(orderId: string, note: string, actorId: string) {
  const order = await db.order.findUnique({ where: { id: orderId }, select: { internalNote: true } });
  if (!order) throw new NotFoundError();
  const value = note.trim() || null;
  await db.$transaction(async (tx) => {
    await tx.order.update({ where: { id: orderId }, data: { internalNote: value } });
    await tx.orderEvent.create({ data: { orderId, type: "note", message: value ? "Belső megjegyzés módosítva" : "Belső megjegyzés törölve", actorId } });
    await audit({ actorId, action: "order.internal_note", entityType: "Order", entityId: orderId, before: { internalNote: order.internalNote }, after: { internalNote: value } }, tx);
  });
}

const PAID_STATES: OrderStatus[] = ["PAID", "PROCESSING", "READY_TO_SHIP", "SHIPPED", "DELIVERED", "COMPLETED"];

export function canIssueInvoice(o: { status: OrderStatus; invoices: Array<{ kind: string }>; payments: Array<{ status: string }> }) {
  const paid = PAID_STATES.includes(o.status) || o.payments.some((p) => p.status === "SUCCEEDED");
  return paid && !o.invoices.some((i) => i.kind === "invoice");
}

/**
 * Mock (TESZT) számla kiállítása fizetett, számla nélküli rendeléshez – ugyanazon az idempotens
 * úton, mint a fizetés utáni automatikus számla (sorok = rendelés, egy rendelés = egy számla).
 * Ha van elakadt számla-feladat az outboxban, azt is lezárja. Valódi számla nem keletkezik.
 */
export async function issueMockInvoice(orderId: string, actorId: string) {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { invoices: true, payments: true } });
  if (!order) throw new NotFoundError();
  if (!canIssueInvoice(order)) throw new UserError("Számla csak fizetett, még számla nélküli rendeléshez állítható ki.");
  let result: Awaited<ReturnType<typeof issueOrderInvoice>>;
  try {
    result = await issueOrderInvoice(orderId);
  } catch (e) {
    if (e instanceof InvoiceMismatchError) throw new UserError(`${e.message} Javítsa a rendelést, mielőtt számlát állít ki.`);
    throw e;
  }
  await retryOrderJobs(orderId); // a függő számla-/e-mail-feladatok lezárása (a számla már létezik → no-op)
  if (result.created)
    await db.$transaction(async (tx) => {
      await tx.orderEvent.create({ data: { orderId, type: "note", message: `Mock számla kiállítva (TESZT): ${result.invoice.number}`, actorId } });
      await audit({ actorId, action: "order.invoice", entityType: "Order", entityId: orderId, after: { invoice: result.invoice.number, isTest: result.invoice.isTest } }, tx);
    });
  return result.invoice;
}

/** Elakadt fizetés utáni feladatok (számla, e-mail) újraindítása az admin felületről. */
export async function retryOrderSideEffects(orderId: string, actorId: string) {
  const r = await retryOrderJobs(orderId);
  await audit({ actorId, action: "order.outbox_retry", entityType: "Order", entityId: orderId, after: r });
  return r;
}

const SHIPMENT_STATUSES: ShipmentStatus[] = ["PENDING", "PACKED", "HANDED_OVER", "IN_TRANSIT", "DELIVERED", "FAILED"];

export async function updateShipment(shipmentId: string, data: { status: string; trackingCode?: string | null }, actorId: string) {
  if (!SHIPMENT_STATUSES.includes(data.status as ShipmentStatus)) throw new UserError("Érvénytelen szállítási állapot.");
  const s = await db.shipment.findUnique({ where: { id: shipmentId } });
  if (!s) throw new NotFoundError();
  const trackingCode = data.trackingCode?.trim() || null;
  await db.$transaction(async (tx) => {
    await tx.shipment.update({ where: { id: shipmentId }, data: { status: data.status as ShipmentStatus, trackingCode, deliveredAt: data.status === "DELIVERED" ? (s.deliveredAt ?? new Date()) : s.deliveredAt } });
    await tx.orderEvent.create({ data: { orderId: s.orderId, type: "shipment", message: `Szállítmány: ${data.status}${trackingCode ? ` · követés: ${trackingCode}` : ""}`, actorId } });
    await audit({ actorId, action: "shipment.update", entityType: "Shipment", entityId: shipmentId, before: { status: s.status, trackingCode: s.trackingCode }, after: { status: data.status, trackingCode } }, tx);
  });
  return s.orderId;
}
