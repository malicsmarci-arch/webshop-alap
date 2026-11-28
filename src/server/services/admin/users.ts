import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { StaffRole } from "@/domain/auth/permissions";
import { staffChangeError } from "@/domain/auth/staff-rules";
import { hashPassword } from "../../auth/password";
import { audit } from "../../audit";
import { db } from "../../db";
import { NotFoundError, UserError } from "../../errors";

export const STAFF_ROLES: StaffRole[] = ["OWNER", "ADMIN", "SALES", "WAREHOUSE", "CONTENT"];

export async function listStaff() {
  return db.user.findMany({
    where: { kind: "STAFF" },
    orderBy: [{ isActive: "desc" }, { staffRole: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, staffRole: true, isActive: true, isDemo: true, lastLoginAt: true, createdAt: true, mfaEnabledAt: true, _count: { select: { sessions: true } } },
  });
}

/** Ideiglenes jelszó: 16 karakter, betű + szám garantáltan (megfelel a passwordIssues szabályainak). */
export function generateTemporaryPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomBytes(16);
  let s = "";
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return `${s.slice(0, 6)}-${s.slice(6, 12)}-${s.slice(12, 14)}${(bytes[0] % 8) + 2}a`;
}

export const createStaffSchema = z.object({
  name: z.string().trim().min(2, "Adja meg a nevet.").max(120),
  email: z.string().trim().toLowerCase().email("Érvénytelen e-mail cím."),
  role: z.enum(["OWNER", "ADMIN", "SALES", "WAREHOUSE", "CONTENT"], { errorMap: () => ({ message: "Válasszon szerepkört." }) }),
});

/** Új munkatárs – az ideiglenes jelszót CSAK egyszer adjuk vissza, tárolni csak a hash-t tároljuk. */
export async function createStaffUser(raw: unknown, actorId: string) {
  const d = createStaffSchema.parse(raw);
  if (await db.user.findUnique({ where: { email: d.email } })) throw new UserError("Ezzel az e-mail címmel már van fiók.");
  const temporaryPassword = generateTemporaryPassword();
  const u = await db.user.create({ data: { name: d.name, email: d.email, kind: "STAFF", staffRole: d.role, passwordHash: await hashPassword(temporaryPassword) } });
  await audit({ actorId, action: "user.create", entityType: "User", entityId: u.id, after: { name: d.name, email: d.email, role: d.role } });
  return { id: u.id, email: u.email, temporaryPassword };
}

async function loadTarget(id: string) {
  const t = await db.user.findUnique({ where: { id }, select: { id: true, kind: true, staffRole: true, isActive: true, email: true } });
  if (!t || t.kind !== "STAFF") throw new NotFoundError("A munkatárs nem található.");
  return t;
}

const activeOwners = () => db.user.count({ where: { kind: "STAFF", staffRole: "OWNER", isActive: true } });

export async function changeStaffRole(targetId: string, role: StaffRole, actorId: string) {
  if (!STAFF_ROLES.includes(role)) throw new UserError("Érvénytelen szerepkör.");
  const t = await loadTarget(targetId);
  const err = staffChangeError({ actorId, targetId, targetRole: t.staffRole as StaffRole | null, targetActive: t.isActive, newRole: role, activeOwnerCount: await activeOwners() });
  if (err) throw new UserError(err);
  if (t.staffRole === role) return;
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: targetId }, data: { staffRole: role } });
    // jogosultság-változáskor a munkamenetek megszűnnek: új belépéssel érvényes az új szerepkör
    await tx.session.deleteMany({ where: { userId: targetId } });
    await audit({ actorId, action: "user.role", entityType: "User", entityId: targetId, before: { role: t.staffRole }, after: { role } }, tx);
  });
}

/** Inaktiválás: minden munkamenet azonnal törlődik. */
export async function setStaffActive(targetId: string, isActive: boolean, actorId: string) {
  const t = await loadTarget(targetId);
  if (!isActive) {
    const err = staffChangeError({ actorId, targetId, targetRole: t.staffRole as StaffRole | null, targetActive: t.isActive, deactivate: true, activeOwnerCount: await activeOwners() });
    if (err) throw new UserError(err);
  }
  if (t.isActive === isActive) return { sessionsKilled: 0 };
  return db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: targetId }, data: { isActive } });
    const killed = isActive ? { count: 0 } : await tx.session.deleteMany({ where: { userId: targetId } });
    await audit({ actorId, action: isActive ? "user.reactivate" : "user.deactivate", entityType: "User", entityId: targetId, before: { isActive: t.isActive }, after: { isActive, sessionsKilled: killed.count } }, tx);
    return { sessionsKilled: killed.count };
  });
}

/** Új ideiglenes jelszó (egyszer megjelenítve), a meglévő munkamenetek törlésével. */
export async function resetStaffPassword(targetId: string, actorId: string) {
  const t = await loadTarget(targetId);
  if (!t.isActive) throw new UserError("Inaktív fiók jelszava nem állítható vissza – előbb aktiválja.");
  const temporaryPassword = generateTemporaryPassword();
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: targetId }, data: { passwordHash: await hashPassword(temporaryPassword) } });
    await tx.session.deleteMany({ where: { userId: targetId } });
    await audit({ actorId, action: "user.password_reset", entityType: "User", entityId: targetId }, tx);
  });
  return { email: t.email, temporaryPassword };
}
