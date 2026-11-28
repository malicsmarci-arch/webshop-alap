import type { Tone } from "@/components/ui/badge";

export const PRODUCT_STATUS_LABEL: Record<string, string> = { DRAFT: "Piszkozat", ACTIVE: "Aktív", ARCHIVED: "Archivált" };
export const PRODUCT_STATUS_TONE: Record<string, Tone> = { DRAFT: "warning", ACTIVE: "success", ARCHIVED: "neutral" };
export const SELL_UNIT_LABEL: Record<string, string> = { PIECE: "darab", PACK: "csomag", SET: "szett" };

export const PRODUCT_TABS = [
  { href: "/admin/termekek", label: "Termékek" },
  { href: "/admin/termekek/uj", label: "Új termék" },
];
