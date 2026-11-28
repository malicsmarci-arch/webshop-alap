import { Badge, type Tone } from "@/components/ui/badge";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/domain/orders/status";

export const ORDER_STATUS_TONE: Record<OrderStatus, Tone> = {
  PENDING_PAYMENT: "warning",
  AWAITING_SHIPPING_QUOTE: "warning",
  AWAITING_TRANSFER: "warning",
  PAID: "info",
  PROCESSING: "oak",
  READY_TO_SHIP: "oak",
  SHIPPED: "info",
  DELIVERED: "success",
  COMPLETED: "success",
  CANCELLED: "neutral",
  REFUNDED: "danger",
};

export function OrderStatusBadge({ status }: { status: string }) {
  const s = status as OrderStatus;
  return <Badge tone={ORDER_STATUS_TONE[s] ?? "neutral"}>{ORDER_STATUS_LABEL[s] ?? status}</Badge>;
}

export const PAYMENT_METHOD_LABEL: Record<string, string> = { mock_card: "Bankkártya (TESZT)", bank_transfer: "Átutalás", cash_on_pickup: "Fizetés átvételkor" };
export const PAYMENT_STATUS_LABEL: Record<string, string> = { PENDING: "Folyamatban", AUTHORIZED: "Engedélyezve", SUCCEEDED: "Sikeres", FAILED: "Sikertelen", CANCELLED: "Megszakítva", REFUNDED: "Visszatérítve" };
export const SHIPMENT_STATUS_LABEL: Record<string, string> = { PENDING: "Előkészítés", PACKED: "Csomagolva", HANDED_OVER: "Átadva a fuvarozónak", IN_TRANSIT: "Úton", DELIVERED: "Kézbesítve", FAILED: "Sikertelen" };
export const EVENT_TYPE_LABEL: Record<string, string> = { status_change: "Állapot", note: "Megjegyzés", email: "E-mail", payment: "Fizetés", shipment: "Szállítás" };

export function addressLines(a: unknown): string[] {
  if (!a || typeof a !== "object") return [];
  const o = a as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === "string" && (o[k] as string).trim() ? (o[k] as string) : null);
  return [s("name"), s("company"), [s("postalCode"), s("city")].filter(Boolean).join(" ") || null, s("street")].filter((x): x is string => !!x);
}
