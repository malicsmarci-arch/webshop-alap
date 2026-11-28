import "server-only";
import { ForbiddenError, MfaRequiredError, UnauthorizedError, partnerCan, staffCan, type PartnerAction, type Permission, type StaffRole } from "@/domain/auth/permissions";
import { getCurrentUser, getSessionContext, type SessionUser } from "./session";

export interface Actor {
  id: string;
  kind: "CUSTOMER" | "PARTNER" | "STAFF";
  staffRole: StaffRole | null;
  email: string;
  name: string;
}

export function toActor(u: SessionUser): Actor {
  return { id: u.id, kind: u.kind, staffRole: u.staffRole as StaffRole | null, email: u.email, name: u.name };
}

export async function requireUser(): Promise<SessionUser> {
  const u = await getCurrentUser();
  if (!u) throw new UnauthorizedError();
  return u;
}

/** Belső munkatárs + adott jogosultság. Minden admin szerverműveletben kötelező. */
export async function requireStaff(perm: Permission): Promise<SessionUser> {
  const u = await requireUser();
  if (u.kind !== "STAFF" || !staffCan(u.staffRole as StaffRole, perm)) throw new ForbiddenError();
  // második faktor: jelszóval igazolt, de MFA-val nem igazolt munkamenet nem kap admin-hozzáférést
  const ctx = await getSessionContext();
  if (!ctx || !ctx.mfa.verified) throw new MfaRequiredError();
  return u;
}

/** Bármely munkatárs (szerepkörtől függetlenül), igazolt második faktorral – pl. a saját biztonsági beállításokhoz. */
export async function requireStaffSession(): Promise<SessionUser> {
  const u = await requireUser();
  if (u.kind !== "STAFF" || !u.staffRole) throw new ForbiddenError();
  const ctx = await getSessionContext();
  if (!ctx || !ctx.mfa.verified) throw new MfaRequiredError();
  return u;
}

export function hasPerm(u: SessionUser | null, perm: Permission): boolean {
  return !!u && u.kind === "STAFF" && staffCan(u.staffRole as StaffRole, perm);
}

export interface PartnerContext {
  user: SessionUser;
  businessAccountId: string;
  companyName: string;
  role: "ADMIN" | "BUYER" | "VIEWER";
  priceListId: string | null;
  paymentTermsDays: number;
}

/**
 * Partneri kontextus: csak JÓVÁHAGYOTT cég tagjaként. A visszaadott
 * businessAccountId-t minden lekérdezésben szűrőként KELL használni –
 * így egy partner sosem lát más partnerhez tartozó adatot.
 */
export function partnerContextOf(u: SessionUser | null): PartnerContext | null {
  if (!u || u.kind !== "PARTNER") return null;
  const m = u.partnerMembers.find((pm) => pm.businessAccount.status === "APPROVED");
  if (!m) return null;
  return {
    user: u,
    businessAccountId: m.businessAccountId,
    companyName: m.businessAccount.companyName,
    role: m.role,
    priceListId: m.businessAccount.priceListId,
    paymentTermsDays: m.businessAccount.paymentTermsDays,
  };
}

export async function requirePartner(action: PartnerAction = "view"): Promise<PartnerContext> {
  const u = await requireUser();
  const ctx = partnerContextOf(u);
  if (!ctx) throw new ForbiddenError("Partneri fiókja még nincs jóváhagyva, vagy nem partneri fiók.");
  if (!partnerCan(ctx.role, action)) throw new ForbiddenError("A partneri szerepköre ehhez nem elegendő.");
  return ctx;
}
