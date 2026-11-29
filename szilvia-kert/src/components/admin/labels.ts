import type { MailStatus, QuoteStatus } from "@prisma/client";

export const STATUS_LABEL: Record<QuoteStatus, string> = { NEW: "Új", CONTACTED: "Felvettem a kapcsolatot", QUOTED: "Ajánlat elküldve", WON: "Megrendelte", LOST: "Nem lett belőle", SPAM: "Kéretlen" };
export const STATUS_STYLE: Record<QuoteStatus, string> = { NEW: "bg-primrose text-ink", CONTACTED: "bg-balaton text-ink", QUOTED: "bg-balaton text-ink", WON: "bg-yew text-white", LOST: "bg-line text-ink", SPAM: "bg-line text-ink" };
export const MAIL_LABEL: Record<MailStatus, string> = { PENDING: "küldés alatt", SENT: "elküldve", FAILED: "sikertelen", SKIPPED: "nem küldtünk" };

export const dateTime = (d: Date) => new Intl.DateTimeFormat("hu-HU", { timeZone: "Europe/Budapest", dateStyle: "medium", timeStyle: "short" }).format(d);
