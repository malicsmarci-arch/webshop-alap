import "server-only";
import { z } from "zod";

export const PAGE_SIZE = 30;

export function pageOf(raw: string | undefined | null): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** "YYYY-MM-DD" → helyi nap eleje / vége; érvénytelen → undefined */
export function dayStart(raw: string | undefined | null): Date | undefined {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const d = new Date(`${raw}T00:00:00`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export function dayEnd(raw: string | undefined | null): Date | undefined {
  const d = dayStart(raw);
  return d ? new Date(d.getTime() + 86_400_000 - 1) : undefined;
}

export function dateRange(from?: string | null, to?: string | null) {
  const gte = dayStart(from);
  const lte = dayEnd(to);
  return gte || lte ? { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) } : undefined;
}

export interface Paged<T> {
  rows: T[];
  total: number;
  page: number;
  pages: number;
}

export function paged<T>(rows: T[], total: number, page: number, size = PAGE_SIZE): Paged<T> {
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / size)) };
}


const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? v.trim().replace(",", ".") : v);

/**
 * Kötelező egész szám űrlapmezőből. FIGYELEM: a `z.coerce.number()` az üres szöveget 0-nak
 * veszi – ez díjaknál/árakál veszélyes (üres mező = 0 Ft). Itt az üres mező hiba.
 */
export function requiredInt(min: number, max?: number, label = "Adjon meg egész számot.") {
  let n = z.number({ required_error: "Kötelező mező.", invalid_type_error: label }).int("Egész szám.").min(min, `Legalább ${min}.`);
  if (max !== undefined) n = n.max(max, `Legfeljebb ${max}.`);
  return z.preprocess((v) => { const b = blankToUndefined(v); return b === undefined ? undefined : Number(b); }, n);
}

export function requiredNumber(min: number, max: number) {
  return z.preprocess((v) => { const b = blankToUndefined(v); return b === undefined ? undefined : Number(b); }, z.number({ required_error: "Kötelező mező.", invalid_type_error: "Adjon meg számot." }).min(min, `${min}–${max}`).max(max, `${min}–${max}`));
}
