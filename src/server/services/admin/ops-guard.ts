import "server-only";
import { ForbiddenError, staffCan, type Permission, type StaffRole } from "@/domain/auth/permissions";
import { db, type Tx } from "../../db";

/**
 * Szolgáltatás-szintű jogosultság-ellenőrzés: az aktort az adatbázisból töltjük be,
 * így a szabály cookie nélkül (integrációs tesztből, háttérfolyamatból) is érvényesül.
 * Az actionök ezen felül a `requireStaff()`-ot is meghívják.
 */
export async function assertStaffPerm(actorId: string, perm: Permission, tx: Tx | typeof db = db): Promise<{ id: string; name: string; staffRole: StaffRole }> {
  const u = await tx.user.findUnique({ where: { id: actorId }, select: { id: true, name: true, kind: true, staffRole: true, isActive: true } });
  if (!u || !u.isActive || u.kind !== "STAFF" || !staffCan(u.staffRole as StaffRole, perm)) throw new ForbiddenError();
  return { id: u.id, name: u.name, staffRole: u.staffRole as StaffRole };
}

/** Audit before/after: JSON-biztos pillanatkép (Date → ISO szöveg). */
export function snap<T>(v: T): unknown {
  return v === undefined || v === null ? v : JSON.parse(JSON.stringify(v));
}
