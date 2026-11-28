import { z } from "zod";
import { boundedArray } from "@/lib/zod-bounded";

/**
 * Kupon-űrlap validálása (admin létrehozás / szerkesztés). Tiszta, I/O nélkül.
 * A beváltáskori ellenőrzés a `src/domain/pricing/pricing.ts` `checkCoupon` függvénye.
 */

const optInt = (min: number, msg: string) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number({ invalid_type_error: msg }).int(msg).min(min, msg).nullable());

const optDate = z.preprocess((v) => {
  if (v === "" || v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}, z.date({ invalid_type_error: "Érvénytelen dátum." }).nullable());

const bool = z.preprocess((v) => v === true || v === "on" || v === "true" || v === "1", z.boolean());

export const couponDraftSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, "A kód legalább 3 karakter.")
      .max(32, "A kód legfeljebb 32 karakter.")
      .regex(/^[A-Z0-9_-]+$/, "A kód csak ékezet nélküli nagybetűt, számot, kötőjelet és aláhúzást tartalmazhat."),
    type: z.enum(["PERCENT", "FIXED", "FREE_SHIPPING"], { errorMap: () => ({ message: "Válasszon kupontípust." }) }),
    value: z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.coerce.number({ required_error: "Adja meg az értéket.", invalid_type_error: "Adjon meg számot." }).int("Egész szám kell.").min(0, "Nem lehet negatív.")).optional(),
    minOrderNet: optInt(0, "Nem negatív egész szám."),
    maxUses: optInt(1, "Legalább 1."),
    perUserLimit: optInt(1, "Legalább 1."),
    validFrom: optDate,
    validUntil: optDate,
    categoryIds: boundedArray(z.string().min(1), 100).default([]),
    b2cOnly: bool,
    isActive: bool,
    campaign: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(80).nullable().optional()),
  })
  .superRefine((c, ctx) => {
    if (c.type !== "FREE_SHIPPING" && c.value === undefined) ctx.addIssue({ code: "custom", path: ["value"], message: "Adja meg az értéket." });
    if (c.type === "PERCENT" && c.value !== undefined && (c.value < 1 || c.value > 100)) ctx.addIssue({ code: "custom", path: ["value"], message: "Százalékos kuponnál 1–100 közötti érték." });
    if (c.type === "FIXED" && c.value !== undefined && c.value < 1) ctx.addIssue({ code: "custom", path: ["value"], message: "Fix kedvezménynél legalább 1 Ft." });
    if (c.validFrom && c.validUntil && c.validUntil <= c.validFrom) ctx.addIssue({ code: "custom", path: ["validUntil"], message: "A lejárat a kezdés után legyen." });
  })
  .transform((c) => ({ ...c, value: c.type === "FREE_SHIPPING" ? 0 : (c.value ?? 0), campaign: c.campaign ?? null }));

export type CouponDraft = z.infer<typeof couponDraftSchema>;

export const COUPON_TYPE_LABEL: Record<CouponDraft["type"], string> = {
  PERCENT: "Százalékos",
  FIXED: "Fix összeg (nettó Ft)",
  FREE_SHIPPING: "Ingyenes szállítás",
};

/** Kupon állapota a listában (aktív / ütemezett / lejárt / elfogyott / kikapcsolt). */
export function couponState(c: { isActive: boolean; validFrom?: Date | null; validUntil?: Date | null; maxUses?: number | null; usedCount: number }, now = new Date()) {
  if (!c.isActive) return { key: "inactive", label: "Kikapcsolva" } as const;
  if (c.validUntil && now > c.validUntil) return { key: "expired", label: "Lejárt" } as const;
  if (c.maxUses !== null && c.maxUses !== undefined && c.usedCount >= c.maxUses) return { key: "exhausted", label: "Elfogyott" } as const;
  if (c.validFrom && now < c.validFrom) return { key: "scheduled", label: "Ütemezett" } as const;
  return { key: "active", label: "Aktív" } as const;
}
