/** Visszáru / reklamáció állapotgép (tiszta logika). */
export type ReturnStatus = "REQUESTED" | "APPROVED" | "REJECTED" | "RECEIVED" | "REFUNDED" | "RESOLVED";
export type ReturnType = "RETURN" | "COMPLAINT";

const BASE: Record<ReturnStatus, ReturnStatus[]> = {
  REQUESTED: ["APPROVED", "REJECTED"],
  APPROVED: ["RECEIVED", "REJECTED"],
  RECEIVED: ["REFUNDED", "RESOLVED"],
  REFUNDED: ["RESOLVED"],
  REJECTED: [],
  RESOLVED: [],
};

/** Reklamációnál a jóváhagyás után visszaküldés nélkül is lezárható (pl. pótlás, helyszíni javítás). */
export function returnTransitions(type: ReturnType, from: ReturnStatus): ReturnStatus[] {
  const t = BASE[from] ?? [];
  return type === "COMPLAINT" && from === "APPROVED" ? [...t, "RESOLVED"] : t;
}

export function canReturnTransition(type: ReturnType, from: ReturnStatus, to: ReturnStatus): boolean {
  return returnTransitions(type, from).includes(to);
}

export const RETURN_STATUS_LABEL: Record<ReturnStatus, string> = {
  REQUESTED: "Beérkezett kérelem",
  APPROVED: "Jóváhagyva",
  REJECTED: "Elutasítva",
  RECEIVED: "Áru visszaérkezett",
  REFUNDED: "Visszatérítve",
  RESOLVED: "Lezárva",
};

export const RETURN_TYPE_LABEL: Record<ReturnType, string> = { RETURN: "Visszáru (elállás)", COMPLAINT: "Reklamáció" };

/** Lezáráshoz / elutasításhoz kötelező a megoldás leírása. */
export function requiresResolution(to: ReturnStatus): boolean {
  return to === "REJECTED" || to === "RESOLVED" || to === "REFUNDED";
}

export interface ReturnItemRef {
  orderItemId: string;
  quantity: number;
}

/** A kérelem tételeinek ellenőrzése a rendelés tételeihez képest. */
export function validateReturnItems(items: ReturnItemRef[], orderItems: Array<{ id: string; quantity: number }>): string[] {
  const errors: string[] = [];
  if (items.length === 0) errors.push("Legalább egy tételt adjon meg.");
  for (const it of items) {
    const oi = orderItems.find((o) => o.id === it.orderItemId);
    if (!oi) errors.push("Ismeretlen rendelési tétel.");
    else if (!Number.isInteger(it.quantity) || it.quantity < 1 || it.quantity > oi.quantity) errors.push(`Érvénytelen mennyiség (1–${oi.quantity}).`);
  }
  return errors;
}
