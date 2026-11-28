import { Badge, type Tone } from "@/components/ui/badge";
import { PARTNER_STATUS_LABEL, type PartnerStatus } from "@/domain/partners/status";

const TONE: Record<PartnerStatus, Tone> = { PENDING: "warning", APPROVED: "success", REJECTED: "neutral", SUSPENDED: "danger" };

export function PartnerStatusBadge({ status }: { status: string }) {
  return <Badge tone={TONE[status as PartnerStatus] ?? "neutral"}>{PARTNER_STATUS_LABEL[status as PartnerStatus] ?? status}</Badge>;
}
