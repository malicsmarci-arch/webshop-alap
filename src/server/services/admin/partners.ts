import "server-only";
import type { PartnerStatus, Prisma } from "@prisma/client";
import { canPartnerTransition, PARTNER_STATUS_LABEL } from "@/domain/partners/status";
import { sendTemplated } from "@/integrations/email";
import { APP_URL } from "@/config/brand";
import { audit } from "../../audit";
import { db } from "../../db";
import { NotFoundError, UserError } from "../../errors";

const STATUSES: PartnerStatus[] = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"];

export async function listPartners(f: { status?: string; q?: string }) {
  const q = f.q?.trim();
  const where: Prisma.BusinessAccountWhereInput = {
    ...(f.status && STATUSES.includes(f.status as PartnerStatus) ? { status: f.status as PartnerStatus } : {}),
    ...(q ? { OR: [{ companyName: { contains: q, mode: "insensitive" } }, { taxNumber: { contains: q } }] } : {}),
  };
  const [rows, counts] = await Promise.all([
    db.businessAccount.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: { priceList: { select: { id: true, name: true } }, _count: { select: { members: true, orders: true } } },
    }),
    db.businessAccount.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  return { rows, counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<Record<PartnerStatus, number>> };
}

export async function getPartner(id: string) {
  const p = await db.businessAccount.findUnique({
    where: { id },
    include: {
      priceList: { select: { id: true, name: true, defaultDiscountPct: true, isDemo: true } },
      members: { orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, name: true, email: true, phone: true, isActive: true, lastLoginAt: true } } } },
      documents: { orderBy: { createdAt: "desc" }, include: { upload: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } } } },
      orders: { orderBy: { placedAt: "desc" }, take: 10, select: { id: true, number: true, status: true, totalGross: true, placedAt: true } },
    },
  });
  if (!p) throw new NotFoundError("A partner nem található.");
  const approver = p.approvedById ? await db.user.findUnique({ where: { id: p.approvedById }, select: { name: true } }) : null;
  const history = await db.auditLog.findMany({ where: { entityType: "BusinessAccount", entityId: id }, orderBy: { createdAt: "desc" }, take: 20, include: { actor: { select: { name: true } } } });
  return { partner: p, approverName: approver?.name ?? null, history };
}

const EMAIL_TEXT: Record<Exclude<PartnerStatus, "PENDING">, { subject: string; body: string[] }> = {
  APPROVED: { subject: "Partneri fiókját jóváhagytuk", body: ["Örömmel értesítjük, hogy partneri fiókját jóváhagytuk.", "Belépés után elérhetők a partneri árak, az ajánlatkérés és a projektek."] },
  REJECTED: { subject: "Partneri regisztráció elbírálása", body: ["Partneri regisztrációját jelenleg nem tudjuk jóváhagyni."] },
  SUSPENDED: { subject: "Partneri fiókját felfüggesztettük", body: ["Partneri fiókját átmenetileg felfüggesztettük. A partneri árak és rendelési funkciók addig nem érhetők el."] },
};

/** Jóváhagyás / elutasítás / felfüggesztés – naplózva, a cég tagjainak demó e-mailt rögzít (dev-outbox). */
export async function setPartnerStatus(id: string, to: PartnerStatus, actorId: string, reason?: string) {
  if (to === "PENDING") throw new UserError("Érvénytelen állapot.");
  const p = await db.businessAccount.findUnique({ where: { id }, include: { members: { include: { user: { select: { email: true, isActive: true } } } } } });
  if (!p) throw new NotFoundError();
  if (!canPartnerTransition(p.status, to)) throw new UserError(`Nem engedélyezett átmenet: ${PARTNER_STATUS_LABEL[p.status]} → ${PARTNER_STATUS_LABEL[to]}`);
  const note = reason?.trim() || null;
  if ((to === "REJECTED" || to === "SUSPENDED") && !note) throw new UserError("Adja meg az indoklást.");
  const data: Prisma.BusinessAccountUpdateInput = { status: to, ...(to === "APPROVED" ? { approvedAt: new Date(), approvedById: actorId } : {}) };
  await db.$transaction(async (tx) => {
    await tx.businessAccount.update({ where: { id }, data });
    const action = to === "APPROVED" ? "partner.approve" : to === "REJECTED" ? "partner.reject" : "partner.suspend";
    await audit({ actorId, action, entityType: "BusinessAccount", entityId: id, before: { status: p.status }, after: { status: to, reason: note } }, tx);
  });
  const recipients = [...new Set(p.members.filter((m) => m.user.isActive).map((m) => m.user.email))];
  const t = EMAIL_TEXT[to];
  for (const email of recipients)
    await sendTemplated(email, `partner_${to.toLowerCase()}`, `${t.subject} – ${p.companyName}`, [...t.body, ...(note && to !== "APPROVED" ? [`Indoklás: ${note}`] : [])], {
      relatedType: "partner",
      relatedId: id,
      ...(to === "APPROVED" ? { cta: { label: "Belépés a partneri felületre", url: `${APP_URL}/belepes?next=/partner` } } : {}),
    });
  return { emailed: recipients.length };
}

/** Árlista és fizetési határidő (pricing:write jogosultság az actionben ellenőrizve). */
export async function updatePartnerCommercial(id: string, input: { priceListId: string | null; paymentTermsDays: number }, actorId: string) {
  if (!Number.isInteger(input.paymentTermsDays) || input.paymentTermsDays < 0 || input.paymentTermsDays > 90) throw new UserError("A fizetési határidő 0–90 nap lehet.");
  const p = await db.businessAccount.findUnique({ where: { id } });
  if (!p) throw new NotFoundError();
  if (input.priceListId && !(await db.priceList.findUnique({ where: { id: input.priceListId } }))) throw new UserError("Ismeretlen árlista.");
  await db.businessAccount.update({ where: { id }, data: { priceListId: input.priceListId, paymentTermsDays: input.paymentTermsDays } });
  await audit({ actorId, action: "partner.commercial", entityType: "BusinessAccount", entityId: id, before: { priceListId: p.priceListId, paymentTermsDays: p.paymentTermsDays }, after: input });
}

export async function updatePartnerNotes(id: string, notes: string, actorId: string) {
  const p = await db.businessAccount.findUnique({ where: { id }, select: { notes: true } });
  if (!p) throw new NotFoundError();
  const value = notes.trim() || null;
  await db.businessAccount.update({ where: { id }, data: { notes: value } });
  await audit({ actorId, action: "partner.notes", entityType: "BusinessAccount", entityId: id, before: { notes: p.notes }, after: { notes: value } });
}
