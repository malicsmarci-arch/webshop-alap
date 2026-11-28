export { formatHuf, gross } from "@/domain/pricing/pricing";

export function formatDate(d: Date | string | null | undefined, withTime = false): string {
  if (!d) return "–";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleString("hu-HU", withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
}

export function formatM2(v: number): string {
  return `${v.toLocaleString("hu-HU", { maximumFractionDigits: 2 })} m²`;
}

export function formatMm(v: number): string {
  return `${Math.round(v).toLocaleString("hu-HU")} mm`;
}
