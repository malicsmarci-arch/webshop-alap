import { Badge, type Tone } from "@/components/ui/badge";
import { RETURN_STATUS_LABEL, RETURN_TYPE_LABEL, type ReturnStatus, type ReturnType } from "@/domain/returns/status";

const TONE: Record<ReturnStatus, Tone> = { REQUESTED: "warning", APPROVED: "info", REJECTED: "neutral", RECEIVED: "oak", REFUNDED: "success", RESOLVED: "success" };

export function ReturnStatusBadge({ status }: { status: string }) {
  return <Badge tone={TONE[status as ReturnStatus] ?? "neutral"}>{RETURN_STATUS_LABEL[status as ReturnStatus] ?? status}</Badge>;
}

export function ReturnTypeBadge({ type }: { type: string }) {
  return <Badge tone={type === "COMPLAINT" ? "danger" : "dark"}>{RETURN_TYPE_LABEL[type as ReturnType] ?? type}</Badge>;
}
