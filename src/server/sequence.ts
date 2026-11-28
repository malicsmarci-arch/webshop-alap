import "server-only";
import { formatDocNumber } from "@/domain/orders/status";
import { db, type Tx } from "./db";

/** Atomikus, évenként induló bizonylatszám (pl. VRL-2026-00001). */
export async function nextNumber(prefix: string, tx: Tx | typeof db = db, now = new Date()): Promise<string> {
  const year = now.getFullYear();
  const key = `seq:${prefix}:${year}`;
  const rows = await tx.$queryRaw<Array<{ value: number }>>`
    INSERT INTO "Setting" ("key", "value", "description", "isPlaceholder", "updatedAt")
    VALUES (${key}, '1'::jsonb, 'Bizonylatszám-számláló', false, now())
    ON CONFLICT ("key") DO UPDATE SET "value" = to_jsonb(("Setting"."value")::text::int + 1), "updatedAt" = now()
    RETURNING ("value")::text::int AS value`;
  return formatDocNumber(prefix, year, Number(rows[0].value));
}
