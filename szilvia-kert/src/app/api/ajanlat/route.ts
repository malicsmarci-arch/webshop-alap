import { NextResponse } from "next/server";
import { after } from "next/server";
import { fieldErrors, quoteSchema } from "@/lib/quote";
import { publicError } from "@/server/errors";
import { log } from "@/server/log";
import { cleanupOrphanPhotos, createQuote, retryFailedNotifications, sendQuoteMails } from "@/server/quotes";
import { enforce, RATE_RULES } from "@/server/rate-limit";
import { recordEvent } from "@/server/events";

/** Ajánlatkérés beküldése. Előbb MENT, csak utána értesít – e-mail-hiba miatt nem veszhet el érdeklődő. */
export async function POST(req: Request) {
  try {
    const raw = await req.text();
    if (raw.length > 20_000) return NextResponse.json({ error: "A kérés túl nagy." }, { status: 413 });
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "Hibás kérés." }, { status: 400 });
    }
    const parsed = quoteSchema.safeParse(json);
    if (!parsed.success) return NextResponse.json({ error: "Kérjük, ellenőrizze a megjelölt mezőket.", fields: fieldErrors(parsed.error) }, { status: 422 });
    const input = parsed.data;
    // Robotszűrés: kitöltött rejtett mező vagy irreálisan gyors beküldés → sikert mutatunk, de nem mentünk.
    if (input.website || (input.elapsedMs !== undefined && input.elapsedMs < 2500)) {
      log.warn("ajánlatkérés robotgyanú miatt eldobva");
      return NextResponse.json({ ok: true, reference: null });
    }
    await enforce(RATE_RULES.quoteSubmit);
    const quote = await createQuote(input);
    after(async () => {
      await recordEvent("quote_submit", input.sourcePath, quote.photos.length ? "with_photos" : "no_photos");
      await sendQuoteMails(quote);
      await retryFailedNotifications().catch(() => undefined);
      await cleanupOrphanPhotos().catch(() => undefined);
    });
    return NextResponse.json({ ok: true, reference: quote.reference });
  } catch (e) {
    const p = publicError(e);
    if (p.status >= 500) log.error("ajánlatkérés mentése sikertelen", { error: e });
    return NextResponse.json({ error: p.status >= 500 ? "Az ajánlatkérést most nem sikerült elmenteni. Kérjük, próbálja újra pár perc múlva." : p.error, code: p.code }, { status: p.status });
  }
}
