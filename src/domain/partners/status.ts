/** B2B partnerfiók állapotgép (tiszta logika). */
export type PartnerStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";

export const PARTNER_TRANSITIONS: Record<PartnerStatus, PartnerStatus[]> = {
  PENDING: ["APPROVED", "REJECTED"],
  APPROVED: ["SUSPENDED"],
  SUSPENDED: ["APPROVED", "REJECTED"],
  REJECTED: ["APPROVED"],
};

export function canPartnerTransition(from: PartnerStatus, to: PartnerStatus): boolean {
  return PARTNER_TRANSITIONS[from]?.includes(to) ?? false;
}

export const PARTNER_STATUS_LABEL: Record<PartnerStatus, string> = {
  PENDING: "Jóváhagyásra vár",
  APPROVED: "Jóváhagyva",
  REJECTED: "Elutasítva",
  SUSPENDED: "Felfüggesztve",
};

export const PARTNER_ACTION_LABEL: Record<Exclude<PartnerStatus, "PENDING">, string> = {
  APPROVED: "Jóváhagyás",
  REJECTED: "Elutasítás",
  SUSPENDED: "Felfüggesztés",
};

export const PARTNER_TYPE_LABEL: Record<string, string> = {
  CARPENTER: "Asztalos",
  INTERIOR_DESIGNER: "Belsőépítész",
  DECORATOR: "Lakberendező",
  GENERAL_CONTRACTOR: "Generálkivitelező",
  CONSTRUCTION: "Építőipari vállalkozás",
  RESELLER: "Viszonteladó",
  DEVELOPER: "Ingatlanfejlesztő",
  OFFICE_FITOUT: "Iroda/üzlet kialakítás",
  OTHER: "Egyéb",
};

export const PARTNER_MEMBER_ROLE_LABEL: Record<string, string> = { ADMIN: "Cégadmin", BUYER: "Beszerző", VIEWER: "Megtekintő" };
