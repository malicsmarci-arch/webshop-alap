import type { StaffRole } from "./permissions";

/**
 * Munkatársi fiókok kezelésének szabályai (tiszta logika):
 *  - saját magát senki nem inaktiválhatja és nem fokozhatja le;
 *  - az utolsó aktív tulajdonos (OWNER) nem inaktiválható és nem fokozható le.
 */
export interface StaffChange {
  actorId: string;
  targetId: string;
  targetRole: StaffRole | null;
  targetActive: boolean;
  /** új szerepkör (szerepkörváltásnál) */
  newRole?: StaffRole;
  /** inaktiválás */
  deactivate?: boolean;
  /** jelenleg aktív OWNER-ek száma (a célszeméllyel együtt) */
  activeOwnerCount: number;
}

export function staffChangeError(c: StaffChange): string | null {
  const removesOwner = c.targetRole === "OWNER" && c.targetActive && (c.deactivate || (c.newRole !== undefined && c.newRole !== "OWNER"));
  if (c.deactivate && c.actorId === c.targetId) return "Saját fiókját nem inaktiválhatja.";
  if (c.newRole !== undefined && c.actorId === c.targetId && c.newRole !== c.targetRole) return "Saját szerepkörét nem módosíthatja.";
  if (removesOwner && c.activeOwnerCount <= 1) return "Az utolsó aktív tulajdonos (OWNER) nem inaktiválható és nem fokozható le.";
  return null;
}

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  OWNER: "Tulajdonos",
  ADMIN: "Adminisztrátor",
  SALES: "Értékesítés",
  WAREHOUSE: "Raktár",
  CONTENT: "Tartalom",
}
