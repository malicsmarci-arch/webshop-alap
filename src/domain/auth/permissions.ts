/**
 * Szerepalapú jogosultságok (RBAC) – a backend MINDEN védett műveletnél ezt ellenőrzi,
 * a felület csak elrejti, amit amúgy sem lehetne végrehajtani.
 */

export type StaffRole = "OWNER" | "ADMIN" | "SALES" | "WAREHOUSE" | "CONTENT";
export type PartnerRole = "ADMIN" | "BUYER" | "VIEWER";

export const PERMISSIONS = [
  "dashboard:read",
  "products:read",
  "products:write",
  "pricing:write",
  "claims:verify",
  "inventory:read",
  "inventory:write",
  "orders:read",
  "orders:write",
  "returns:write",
  "customers:read",
  "partners:read",
  "partners:approve",
  "marketing:read",
  "marketing:write",
  "content:write",
  "integrations:read",
  "integrations:write",
  "settings:write",
  "users:manage",
  "audit:read",
  "outbox:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL = new Set<Permission>(PERMISSIONS);

export const ROLE_PERMISSIONS: Record<StaffRole, ReadonlySet<Permission>> = {
  OWNER: ALL,
  ADMIN: new Set(PERMISSIONS.filter((p) => p !== "users:manage")),
  SALES: new Set<Permission>([
    "dashboard:read", "products:read", "inventory:read", "orders:read", "orders:write", "returns:write",
    "customers:read", "partners:read", "partners:approve", "marketing:read", "outbox:read",
  ]),
  WAREHOUSE: new Set<Permission>(["dashboard:read", "products:read", "inventory:read", "inventory:write", "orders:read", "orders:write", "returns:write"]),
  CONTENT: new Set<Permission>(["dashboard:read", "products:read", "products:write", "marketing:read", "marketing:write", "content:write"]),
};

export function staffCan(role: StaffRole | null | undefined, perm: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.has(perm) ?? false;
}

export type PartnerAction = "view" | "order" | "quote" | "manage_members" | "edit_company";

export function partnerCan(role: PartnerRole, action: PartnerAction): boolean {
  switch (action) {
    case "view":
      return true;
    case "order":
    case "quote":
      return role === "ADMIN" || role === "BUYER";
    case "manage_members":
    case "edit_company":
      return role === "ADMIN";
  }
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = "Nincs jogosultsága ehhez a művelethez.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/** Munkatárs jelszóval belépett, de a második faktor ebben a munkamenetben még nincs igazolva. */
export class MfaRequiredError extends Error {
  readonly status = 401;
  constructor(message = "Kétlépcsős azonosítás szükséges. Lépjen be újra, és adja meg a hitelesítő alkalmazás kódját.") {
    super(message);
    this.name = "MfaRequiredError";
  }
}

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "Bejelentkezés szükséges.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

/** Magyar adószám formátum: 8 számjegy-1 számjegy-2 számjegy (pl. 12345678-2-20), CDV ellenőrzéssel */
export function isValidHuTaxNumber(tax: string): boolean {
  const m = tax.trim().match(/^(\d{8})-?([1-5])-?(\d{2})$/);
  if (!m) return false;
  const digits = m[1].split("").map(Number);
  const weights = [9, 7, 3, 1, 9, 7, 3];
  const sum = weights.reduce((s, w, i) => s + w * digits[i], 0);
  const check = (10 - (sum % 10)) % 10;
  return check === digits[7];
}
