/** B2B partnertípusok és -státuszok megjelenítési címkéi (tiszta, I/O nélkül). */
export const PARTNER_TYPES = ["BUSINESS", "PROFESSIONAL", "INSTITUTION", "RESELLER", "OTHER"] as const;
export type PartnerTypeCode = (typeof PARTNER_TYPES)[number];

export const PARTNER_TYPE_LABEL: Record<PartnerTypeCode, string> = {
  BUSINESS: "Cég, vállalkozás",
  PROFESSIONAL: "Szakmai felhasználó, egyéni vállalkozó",
  INSTITUTION: "Intézmény, iskola, egyesület",
  RESELLER: "Viszonteladó",
  OTHER: "Egyéb",
};

export const PARTNER_STATUS_LABEL = { PENDING: "Jóváhagyásra vár", APPROVED: "Jóváhagyva", REJECTED: "Elutasítva", SUSPENDED: "Felfüggesztve" } as const;

export const PARTNER_ROLE_LABEL = { ADMIN: "Adminisztrátor", BUYER: "Beszerző", VIEWER: "Megtekintő" } as const;

export const PARTNER_ROLE_HINT = {
  ADMIN: "Cégadatok, ügyintézők kezelése, rendelés és ajánlatkérés",
  BUYER: "Rendelhet és ajánlatot kérhet",
  VIEWER: "Csak megtekintés (árlista, rendelések, projektek)",
} as const;

/** Magyar adószám egységes formára hozása: 12345678-1-12 */
export function normalizeHuTaxNumber(tax: string): string {
  const d = tax.replace(/\D/g, "");
  return d.length === 11 ? `${d.slice(0, 8)}-${d.slice(8, 9)}-${d.slice(9)}` : tax.trim();
}
