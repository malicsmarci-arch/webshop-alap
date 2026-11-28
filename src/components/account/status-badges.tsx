import { Badge, type Tone } from "@/components/ui/badge";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/domain/orders/status";

const ORDER_TONE: Record<OrderStatus, Tone> = {
  PENDING_PAYMENT: "warning", AWAITING_SHIPPING_QUOTE: "warning", AWAITING_TRANSFER: "warning", PAID: "info", PROCESSING: "info",
  READY_TO_SHIP: "info", SHIPPED: "info", DELIVERED: "success", COMPLETED: "success", CANCELLED: "neutral", REFUNDED: "neutral",
};

export function OrderStatusBadge({ status }: { status: string }) {
  return <Badge tone={ORDER_TONE[status as OrderStatus] ?? "neutral"}>{ORDER_STATUS_LABEL[status as OrderStatus] ?? status}</Badge>;
}
