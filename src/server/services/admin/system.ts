import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "../../db";
import { NotFoundError } from "../../errors";
import { dateRange, paged } from "./util";

// ---------------------------------------------------------------- Auditnapló

const AUDIT_PAGE = 50;

export async function listAudit(f: { entityType?: string; actorId?: string; action?: string; from?: string; to?: string; page?: number }) {
  const page = f.page ?? 1;
  const where: Prisma.AuditLogWhereInput = {
    ...(f.entityType ? { entityType: f.entityType } : {}),
    ...(f.actorId ? { actorId: f.actorId } : {}),
    ...(f.action ? { action: { startsWith: f.action } } : {}),
    ...(dateRange(f.from, f.to) ? { createdAt: dateRange(f.from, f.to) } : {}),
  };
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * AUDIT_PAGE, take: AUDIT_PAGE, include: { actor: { select: { id: true, name: true, email: true } } } }),
    db.auditLog.count({ where }),
  ]);
  return paged(rows, total, page, AUDIT_PAGE);
}

export async function auditFilterOptions() {
  const [types, actorIds] = await Promise.all([
    db.auditLog.groupBy({ by: ["entityType"], _count: { _all: true }, orderBy: { entityType: "asc" } }),
    db.auditLog.groupBy({ by: ["actorId"], where: { actorId: { not: null } } }),
  ]);
  const actors = await db.user.findMany({ where: { id: { in: actorIds.map((a) => a.actorId!).filter(Boolean) } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  return { entityTypes: types.map((t) => ({ value: t.entityType, count: t._count._all })), actors };
}

export async function getAuditEntry(id: string) {
  const e = await db.auditLog.findUnique({ where: { id }, include: { actor: { select: { name: true, email: true } } } });
  if (!e) throw new NotFoundError("A naplóbejegyzés nem található.");
  return e;
}

// ---------------------------------------------------------------- Demó postafiók

export async function listOutbox(f: { q?: string; template?: string; page?: number }) {
  const page = f.page ?? 1;
  const q = f.q?.trim();
  const where: Prisma.OutboundEmailWhereInput = {
    ...(f.template ? { template: f.template } : {}),
    ...(q ? { OR: [{ to: { contains: q, mode: "insensitive" } }, { subject: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [rows, total, templates] = await Promise.all([
    db.outboundEmail.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * AUDIT_PAGE, take: AUDIT_PAGE, select: { id: true, to: true, subject: true, template: true, provider: true, status: true, relatedType: true, relatedId: true, createdAt: true } }),
    db.outboundEmail.count({ where }),
    db.outboundEmail.groupBy({ by: ["template"], _count: { _all: true }, orderBy: { template: "asc" } }),
  ]);
  return { ...paged(rows, total, page, AUDIT_PAGE), templates: templates.map((t) => ({ value: t.template, count: t._count._all })) };
}

export async function getOutboundEmail(id: string) {
  const m = await db.outboundEmail.findUnique({ where: { id } });
  if (!m) throw new NotFoundError("Az üzenet nem található.");
  return m;
}
