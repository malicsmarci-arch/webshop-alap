import "server-only";
import { db } from "./db";

/** A mérési terv eseményei – lásd docs/MERES.md. A nevek GA4-ben is ugyanezek. */
export const EVENT_NAMES = ["quote_cta_click", "quote_open", "quote_start", "quote_step", "quote_submit", "photo_upload", "phone_click", "email_click", "service_view"] as const;
export type EventName = (typeof EVENT_NAMES)[number];

/** Saját, süti és látogatóazonosító nélküli számláló. Személyes adat nem kerül bele. */
export async function recordEvent(name: EventName, path?: string | null, detail?: string | null): Promise<void> {
  try {
    await db.siteEvent.create({ data: { name, path: path?.slice(0, 200) ?? null, detail: detail?.slice(0, 80) ?? null } });
  } catch {
    /* a mérés hibája nem érintheti a látogatót */
  }
}
