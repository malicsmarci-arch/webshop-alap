import "server-only";
import type { Prisma, ReturnStatus, ReturnType } from "@prisma/client";
import { canReturnTransition, requiresResolution, RETURN_STATUS_LABEL, RETURN_TYPE_LABEL, returnTransitions, validateReturnItems, type ReturnItemRef } from "@/domain/returns/status";
import { sendTemplated } from "@/integrations/email";
import { audit } from "../../audit";
import { db } from "../../db";
import { NotFoundError, UserError } from "../../errors";
import { nextNumber } from "../../sequence";
import { moveStock } from "../inventory";

const STATUSES: ReturnStatus[] = ["REQUESTED", "APPROVED", "REJECTED", "RECEIVED", "REFUNDED", "RESOLVED"];

export async function listReturns(f: { type?: string; status?: string; q?: string }) {
  const q = f.q?.trim();
  const where: Prisma.ReturnRequestWhereInput = {
    ...(f.type === "RETURN" || f.type === "COMPLAINT" ? { type: f.type } : {}),
    ...(f.status && STATUSES.includes(f.status as ReturnStatus) ? { status: f.status as ReturnStatus } : {}),
    ...(q ? { OR: [{ number: { contains: q, mode: "insensitive" } }, { order: { number: { contains: q, mode: "insensitive" } } }, { order: { email: { contains: q, mode: "insensitive" } } }] } : {}),
  };
  return db.returnRequest.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { order: { select: { id: true, number: true, customerName: true, email: true } } },
  });
}

export function parseReturnItems(raw: unknown): ReturnItemRef[] {
  return Array.isArray(raw) ? raw.filter((x): x is ReturnItemRef => !!x && typeof x === "object" && "orderItemId" in x).map((x) => ({ orderItemId: String(x.orderItemId), quantity: Number(x.quantity) })) : [];
}

export async function getReturn(id: string) {
  const r = await db.returnRequest.findUnique({
    where: { id },
    include: { order: { include: { items: { orderBy: { id: "asc" } } } }, user: { select: { name: true, email: true } } },
  });
  if (!r) throw new NotFoundError("A kérelem nem található.");
  const items = parseReturnItems(r.items).map((ri) => ({ ...ri, orderItem: r.order.items.find((oi) => oi.id === ri.orderItemId) ?? null }));
  const stockMoves = await db.stockMovement.findMany({ where: { reference: `RMA:${r.number}` }, orderBy: { createdAt: "asc" } });
  const history = await db.auditLog.findMany({ where: { entityType: "ReturnRequest", entityId: id }, orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true } } } });
  return { request: r, items, stockMoves, history, allowed: returnTransitions(r.type, r.status) };
}

/** Admin által rögzített kérelem (pl. telefonos bejelentés). Szám: RMA-ÉÉÉÉ-NNNNN. */
export async function createReturn(input: { orderNumber: string; type: ReturnType; reason: string; items: ReturnItemRef[] }, actorId: string) {
  const reason = input.reason.trim();
  if (reason.length < 5) throw new UserError("Adja meg az indoklást (legalább 5 karakter).");
  const order = await db.order.findUnique({ where: { number: input.orderNumber.trim().toUpperCase() }, include: { items: true } });
  if (!order) throw new UserError("Nincs ilyen számú rendelés.");
  const errs = validateReturnItems(input.items, order.items);
  if (errs.length) throw new UserError(errs.join(" "));
  return db.$transaction(async (tx) => {
    const number = await nextNumber("RMA", tx);
    const r = await tx.returnRequest.create({ data: { number, orderId: order.id, userId: order.userId, type: input.type, reason, items: input.items as never } });
    await tx.orderEvent.create({ data: { orderId: order.id, type: "note", message: `${RETURN_TYPE_LABEL[input.type]} rögzítve: ${number}`, actorId } });
    await audit({ actorId, action: "return.create", entityType: "ReturnRequest", entityId: r.id, after: { number, type: input.type, orderNumber: order.number, items: input.items } }, tx);
    return r;
  });
}

export type StockAction = "none" | "RETURN" | "SCRAP";

/**
 * Állapotváltás. RECEIVED állapotba lépéskor opcionális készletmozgás:
 *  - RETURN: a visszaérkezett, értékesíthető áru visszakerül a készletbe
 *  - SCRAP: sérült áru – selejtként könyvelve (visszavételezés + selejtezés)
 */
export async function changeReturnStatus(id: string, to: ReturnStatus, actorId: string, opts: { resolution?: string; stockAction?: StockAction; notifyCustomer?: boolean } = {}) {
  const r = await db.returnRequest.findUnique({ where: { id }, include: { order: { include: { items: true } } } });
  if (!r) throw new NotFoundError();
  if (!STATUSES.includes(to)) throw new UserError("Érvénytelen állapot.");
  if (!canReturnTransition(r.type, r.status, to)) throw new UserError(`Nem engedélyezett átmenet: ${RETURN_STATUS_LABEL[r.status]} → ${RETURN_STATUS_LABEL[to]}`);
  const resolution = opts.resolution?.trim() || r.resolution || null;
  if (requiresResolution(to) && !resolution) throw new UserError("Ehhez az állapothoz adja meg a megoldás / döntés leírását.");
  const stockAction: StockAction = to === "RECEIVED" ? (opts.stockAction ?? "none") : "none";
  const items = parseReturnItems(r.items);

  await db.$transaction(async (tx) => {
    const ref = `RMA:${r.number}`;
    if (stockAction !== "none") {
      for (const it of items) {
        const oi = r.order.items.find((o) => o.id === it.orderItemId);
        if (!oi) continue;
        // Mindkét esetben visszavételezzük; sérült árunál azonnal selejtezzük (nyomon követhető mozgások).
        await moveStock(tx, { variantId: oi.variantId, qty: it.quantity, type: "RETURN", reference: ref, note: `Visszáru: ${r.number}`, actorId });
        if (stockAction === "SCRAP") await moveStock(tx, { variantId: oi.variantId, qty: it.quantity, type: "SCRAP", reference: ref, note: `Sérült visszáru selejtezése: ${r.number}`, actorId });
      }
    }
    await tx.returnRequest.update({ where: { id }, data: { status: to, resolution } });
    await tx.orderEvent.create({ data: { orderId: r.orderId, type: "note", message: `${r.number}: ${RETURN_STATUS_LABEL[r.status]} → ${RETURN_STATUS_LABEL[to]}${stockAction !== "none" ? ` (készlet: ${stockAction === "RETURN" ? "visszavételezve" : "selejtezve"})` : ""}`, actorId } });
    await audit({ actorId, action: "return.status", entityType: "ReturnRequest", entityId: id, before: { status: r.status, resolution: r.resolution }, after: { status: to, resolution, stockAction } }, tx);
  });

  if (opts.notifyCustomer !== false)
    await sendTemplated(r.order.email, "return_status", `${RETURN_TYPE_LABEL[r.type]} – ${r.number}: ${RETURN_STATUS_LABEL[to]}`, [
      `A(z) ${r.order.number} rendeléshez tartozó ${r.number} számú kérelem új állapota: ${RETURN_STATUS_LABEL[to]}.`,
      ...(resolution && requiresResolution(to) ? [`Döntés / megoldás: ${resolution}`] : []),
    ], { relatedType: "return", relatedId: id });
}

export async function updateResolution(id: string, resolution: string, actorId: string) {
  const r = await db.returnRequest.findUnique({ where: { id } });
  if (!r) throw new NotFoundError();
  const value = resolution.trim() || null;
  await db.returnRequest.update({ where: { id }, data: { resolution: value } });
  await audit({ actorId, action: "return.resolution", entityType: "ReturnRequest", entityId: id, before: { resolution: r.resolution }, after: { resolution: value } });
}

/** Rendelés tételei új kérelem rögzítéséhez. */
export async function orderForReturn(number: string) {
  return db.order.findUnique({ where: { number: number.trim().toUpperCase() }, select: { id: true, number: true, customerName: true, status: true, items: { orderBy: { id: "asc" }, select: { id: true, name: true, sku: true, quantity: true } } } });
}
