import { z, type ZodTypeAny } from "zod";

/**
 * Korlátos gyűjtemények kívülről jövő adathoz (GHSA-mrhx-c7xc-m3w5).
 *
 * A zod 3 `z.array(...).max(n)` a hosszkorlát megsértése UTÁN is végigellenőrzi az összes elemet, és
 * minden hibás elemhez hibaobjektumot gyűjt – egy nagy tömb így sok memóriát foglalhat. Ezek a segédek a
 * hosszt / kulcsszámot az elemek feldolgozása ELŐTT nézik, és túllépésnél azonnal (fatal) megállnak.
 * A `src/` alatt a nyers `z.array(` / `z.record(` tiltott (lásd zod-bounded.test.ts).
 */
export function boundedArray<T extends ZodTypeAny>(item: T, max: number, message = `Legfeljebb ${max} elem adható meg.`) {
  return z
    .unknown()
    .superRefine((v, ctx) => {
      if (Array.isArray(v) && v.length > max) ctx.addIssue({ code: z.ZodIssueCode.too_big, maximum: max, type: "array", inclusive: true, message, fatal: true });
    })
    .pipe(z.array(item).max(max, message));
}

export function boundedRecord<T extends ZodTypeAny>(value: T, maxKeys: number, message = `Legfeljebb ${maxKeys} kulcs adható meg.`) {
  return z
    .unknown()
    .superRefine((v, ctx) => {
      if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > maxKeys)
        ctx.addIssue({ code: z.ZodIssueCode.too_big, maximum: maxKeys, type: "set", inclusive: true, message, fatal: true });
    })
    .pipe(z.record(value));
}
