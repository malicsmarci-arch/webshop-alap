import { z } from "zod";

/**
 * Űrlap-segédek a Server Actionökhöz: FormData → zod-barát objektum,
 * üres mező → undefined/null, jelölőnégyzet → boolean.
 */
export function formObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && !k.startsWith("$ACTION")) out[k] = v;
  return out;
}

const emptyToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? v.trim() : v);

export const zText = (max = 200) => z.preprocess(emptyToUndef, z.string().max(max, `Legfeljebb ${max} karakter.`));
export const zReqText = (max = 200, msg = "Kötelező mező.") => z.preprocess(emptyToUndef, z.string({ required_error: msg }).min(1, msg).max(max, `Legfeljebb ${max} karakter.`));
export const zOptText = (max = 200) => z.preprocess(emptyToUndef, z.string().max(max, `Legfeljebb ${max} karakter.`).optional());
/** üres → null (Prisma nullable mezőhöz) */
export const zNullText = (max = 200) => z.preprocess((v) => emptyToUndef(v) ?? null, z.string().max(max, `Legfeljebb ${max} karakter.`).nullable());

const toNum = (v: unknown) => {
  const e = emptyToUndef(v);
  if (e === undefined) return undefined;
  const n = Number(String(e).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};
export const zInt = (min = 0, max = 1_000_000_000) => z.preprocess(toNum, z.number({ required_error: "Kötelező mező.", invalid_type_error: "Számot adjon meg." }).int("Egész számot adjon meg.").min(min, `Legalább ${min}.`).max(max, `Legfeljebb ${max}.`));
export const zOptInt = (min = 0, max = 1_000_000_000) => z.preprocess(toNum, z.number({ invalid_type_error: "Számot adjon meg." }).int("Egész számot adjon meg.").min(min, `Legalább ${min}.`).max(max, `Legfeljebb ${max}.`).optional());
export const zNullInt = (min = 0, max = 1_000_000_000) => z.preprocess((v) => toNum(v) ?? null, z.number({ invalid_type_error: "Számot adjon meg." }).int("Egész számot adjon meg.").min(min, `Legalább ${min}.`).max(max, `Legfeljebb ${max}.`).nullable());
export const zNullFloat = (min = 0, max = 1_000_000) => z.preprocess((v) => toNum(v) ?? null, z.number({ invalid_type_error: "Számot adjon meg." }).min(min, `Legalább ${min}.`).max(max, `Legfeljebb ${max}.`).nullable());
export const zFloat = (min = 0, max = 1_000_000) => z.preprocess(toNum, z.number({ required_error: "Kötelező mező.", invalid_type_error: "Számot adjon meg." }).min(min, `Legalább ${min}.`).max(max, `Legfeljebb ${max}.`));
export const zBool = z.preprocess((v) => v === "on" || v === "true" || v === "1" || v === true, z.boolean());
export const zNullDate = z.preprocess((v) => {
  const e = emptyToUndef(v);
  if (e === undefined) return null;
  const d = new Date(String(e));
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}, z.date({ invalid_type_error: "Érvénytelen dátum." }).nullable());
export const zId = z.string().min(1).max(64);
