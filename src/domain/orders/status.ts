/** Rendelési állapotgép – csak az itt felsorolt átmenetek engedélyezettek. */
export type OrderStatus =
  | "PENDING_PAYMENT"
  | "AWAITING_SHIPPING_QUOTE"
  | "AWAITING_TRANSFER"
  | "PAID"
  | "PROCESSING"
  | "READY_TO_SHIP"
  | "SHIPPED"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED"
  | "REFUNDED";

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  AWAITING_SHIPPING_QUOTE: ["PENDING_PAYMENT", "AWAITING_TRANSFER", "CANCELLED"],
  PENDING_PAYMENT: ["PAID", "CANCELLED", "AWAITING_TRANSFER"],
  AWAITING_TRANSFER: ["PAID", "CANCELLED", "PROCESSING"], // partneri halasztott fizetésnél a gyártás indulhat
  PAID: ["PROCESSING", "READY_TO_SHIP", "REFUNDED", "CANCELLED"],
  PROCESSING: ["READY_TO_SHIP", "CANCELLED"],
  READY_TO_SHIP: ["SHIPPED", "DELIVERED", "PROCESSING"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: ["COMPLETED", "REFUNDED"],
  COMPLETED: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Fizetésre vár",
  AWAITING_SHIPPING_QUOTE: "Fuvardíj-ajánlatra vár",
  AWAITING_TRANSFER: "Átutalásra vár",
  PAID: "Fizetve",
  PROCESSING: "Előkészítés alatt",
  READY_TO_SHIP: "Szállításra kész",
  SHIPPED: "Szállítás alatt",
  DELIVERED: "Kézbesítve",
  COMPLETED: "Lezárva",
  CANCELLED: "Törölve",
  REFUNDED: "Visszatérítve",
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Készletfoglalás felszabadítása ezekbe az állapotokba lépéskor */
export const RELEASES_RESERVATION: OrderStatus[] = ["CANCELLED"];
/** Készletből kiadás (foglalás -> eladás) */
export const CONSUMES_STOCK: OrderStatus[] = ["SHIPPED", "DELIVERED"];

export function formatDocNumber(prefix: string, year: number, seq: number): string {
  return `${prefix}-${year}-${String(seq).padStart(5, "0")}`;
}
