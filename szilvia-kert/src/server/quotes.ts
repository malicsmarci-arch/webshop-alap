import "server-only";
import { randomInt } from "node:crypto";
import { Prisma, type QuoteRequest, type QuotePhoto } from "@prisma/client";
import { SITE } from "@/config/site";
import { CONSENT_VERSION, contactPreferenceLabel, frequencyLabel, gardenSizeLabel, normalizePhone, serviceLabel, type QuoteInput } from "@/lib/quote";
import { db } from "./db";
import { renderMail, sendMail } from "./email";
import { retentionMonths, siteUrl } from "./env";
import { deleteStoredImage } from "./images";
import { log } from "./log";
import { objectStore } from "./storage";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Rövid, telefonban is bediktálható azonosító, pl. "K-7H2QX". */
function newReference(): string {
  return "K-" + Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

export type QuoteWithPhotos = QuoteRequest & { photos: QuotePhoto[] };

/**
 * @param suspicious robotgyanús beküldés: ugyanúgy MENTJÜK, csak „Kéretlen” állapotban és értesítés nélkül.
 * Így egy tévesen robotnak nézett valódi érdeklődő sem vész el – az adminban megtalálható.
 */
export async function createQuote(input: QuoteInput, suspicious = false): Promise<QuoteWithPhotos & { duplicate?: boolean }> {
  let quote: QuoteWithPhotos;
  try {
    quote = await db.$transaction(async (tx) => {
      const created = await tx.quoteRequest.create({
        data: {
          reference: newReference(),
          draftToken: input.draftToken,
          status: suspicious ? "SPAM" : "NEW",
          notifyStatus: suspicious ? "SKIPPED" : "PENDING",
          name: input.name,
          phone: normalizePhone(input.phone),
          email: input.email || null,
          settlement: input.settlement,
          services: input.services,
          frequency: input.frequency,
          gardenSize: input.gardenSize ?? null,
          message: input.message,
          contactPreference: input.contactPreference,
          consentAt: new Date(),
          consentVersion: CONSENT_VERSION,
          sourcePath: input.sourcePath ?? null,
          customerMail: input.email && !suspicious ? "PENDING" : "SKIPPED",
        },
      });
      // csak az ehhez a kitöltéshez (draftToken) tartozó, még szabad fotók kapcsolhatók
      if (input.photoIds.length) await tx.quotePhoto.updateMany({ where: { id: { in: input.photoIds }, draftToken: input.draftToken, quoteId: null }, data: { quoteId: created.id } });
      return tx.quoteRequest.findUniqueOrThrow({ where: { id: created.id }, include: { photos: { orderBy: { createdAt: "asc" } } } });
    });
  } catch (e) {
    // Ugyanez a kitöltés már be lett küldve (pl. a válasz elveszett a hálózaton, és a látogató újra megnyomta a gombot):
    // nem hozunk létre második kérést, hanem az elsőt adjuk vissza – ugyanazzal az azonosítóval.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && String(e.meta?.target ?? "").includes("draftToken")) {
      const existing = await db.quoteRequest.findUnique({ where: { draftToken: input.draftToken }, include: { photos: { orderBy: { createdAt: "asc" } } } });
      if (existing) {
        log.info("ismételt beküldés – a meglévő kérést adjuk vissza", { reference: existing.reference });
        return { ...existing, duplicate: true };
      }
    }
    throw e;
  }
  log.info("ajánlatkérés rögzítve", { reference: quote.reference, photos: quote.photos.length, suspicious });
  return quote;
}

function quoteRows(q: QuoteWithPhotos): [string, string][] {
  return [
    ["Azonosító", q.reference],
    ["Név", q.name],
    ["Telefon", q.phone],
    ["E-mail", q.email ?? "–"],
    ["Válasz módja", contactPreferenceLabel(q.contactPreference)],
    ["Település", q.settlement],
    ["Munka", q.services.map(serviceLabel).join(", ")],
    ["Gyakoriság", frequencyLabel(q.frequency)],
    ["Kert mérete", gardenSizeLabel(q.gardenSize)],
    ["Leírás", q.message || "–"],
    ["Fotók", `${q.photos.length} db`],
  ];
}

const MAX_ATTACH_BYTES = 8 * 1024 * 1024;
export const MAX_MAIL_ATTEMPTS = 8;

/**
 * Mennyit várunk a következő próbálkozásig: 1, 2, 4, 8 … perc, legfeljebb 6 óra.
 * Nyolc kísérlettel ez nagyjából fél napot fed le – egy átmeneti szolgáltatói hiba ennyi idő alatt elmúlik.
 */
export function retryDelayMs(attempts: number): number {
  return Math.min(6 * 60, 2 ** Math.max(0, attempts - 1)) * 60_000;
}

/** Esedékes-e az újrapróbálás (tiszta függvény, teszttel). */
export function retryDue(attempts: number, lastAttemptAt: Date | null, now = new Date()): boolean {
  if (attempts >= MAX_MAIL_ATTEMPTS) return false;
  if (!lastAttemptAt) return true;
  return now.getTime() - lastAttemptAt.getTime() >= retryDelayMs(attempts);
}

/**
 * A visszaigazoló levél tartalma. SZÁNDÉKOSAN nem tartalmaz semmit, amit a beküldő szabadon írhatott
 * (név, település, leírás): a levél bármely megadott címre kimegy, így szabad szöveggel a weboldal
 * nevében lehetne kéretlen vagy megtévesztő üzenetet küldeni másoknak. Csak rögzített szöveg és az azonosító szerepel.
 */
export function customerMailContent(q: Pick<QuoteWithPhotos, "reference" | "services" | "photos">): { html: string; text: string } {
  return renderMail({
    heading: "Megkaptam az ajánlatkérését",
    paragraphs: [
      "Köszönöm, hogy megkeresett. Átnézem, amit írt, és a megadott elérhetőségen jelentkezem.",
      `Ha telefonon keresne, erre az azonosítóra hivatkozhat: ${q.reference}.`,
      `A kért munka: ${q.services.map(serviceLabel).join(", ")}${q.photos.length ? ` (${q.photos.length} fotóval)` : ""}.`,
      "Ha nem Ön küldte ezt az ajánlatkérést, hagyja figyelmen kívül ezt a levelet.",
      `Üdvözlettel: ${SITE.owner}`,
    ],
  });
}

/**
 * Értesítés Szilviának (a fotókkal csatolmányként) és visszaigazolás az érdeklődőnek.
 * A kérés ekkor már el van mentve; a levél sikertelensége csak az állapotot jelöli, később újrapróbáljuk.
 */
export async function sendQuoteMails(q: QuoteWithPhotos): Promise<void> {
  const notifyTo = process.env.NOTIFY_EMAIL?.trim();
  if (q.notifyStatus === "PENDING" || q.notifyStatus === "FAILED") {
    try {
      if (!notifyTo) {
        await db.quoteRequest.update({ where: { id: q.id }, data: { notifyStatus: "SKIPPED" } });
      } else {
        const attachments: { name: string; content: Buffer }[] = [];
        let total = 0;
        for (const [i, p] of q.photos.entries()) {
          if (total + p.sizeBytes > MAX_ATTACH_BYTES) break;
          attachments.push({ name: `${q.reference}-foto-${i + 1}.jpg`, content: await objectStore().get(p.storageKey) });
          total += p.sizeBytes;
        }
        const { html, text } = renderMail({ heading: `Új ajánlatkérés: ${q.name}, ${q.settlement}`, rows: quoteRows(q), cta: { label: "Megnyitás a postafiókban", url: `${siteUrl()}/admin/ajanlat/${q.id}` } });
        const r = await sendMail({ to: notifyTo, subject: `Új ajánlatkérés – ${q.name} (${q.settlement})`, html, text, replyTo: q.email ?? undefined, attachments, idempotencyKey: `notify-${q.id}` });
        await db.quoteRequest.update({ where: { id: q.id }, data: { notifyStatus: r === "sent" ? "SENT" : "SKIPPED", notifyAttempts: { increment: 1 }, mailLastAttemptAt: new Date() } });
      }
    } catch (e) {
      log.error("értesítő e-mail sikertelen", { reference: q.reference, attempt: q.notifyAttempts + 1, error: e });
      await db.quoteRequest.update({ where: { id: q.id }, data: { notifyStatus: "FAILED", notifyAttempts: { increment: 1 }, mailLastAttemptAt: new Date() } }).catch(() => undefined);
    }
  }
  if (q.email && (q.customerMail === "PENDING" || q.customerMail === "FAILED")) {
    try {
      const { html, text } = customerMailContent(q);
      const r = await sendMail({ to: q.email, subject: "Megkaptam az ajánlatkérését", html, text, replyTo: notifyTo, idempotencyKey: `customer-${q.id}` });
      await db.quoteRequest.update({ where: { id: q.id }, data: { customerMail: r === "sent" ? "SENT" : "SKIPPED", customerAttempts: { increment: 1 }, mailLastAttemptAt: new Date() } });
    } catch (e) {
      log.error("visszaigazoló e-mail sikertelen", { reference: q.reference, error: e });
      await db.quoteRequest.update({ where: { id: q.id }, data: { customerMail: "FAILED", customerAttempts: { increment: 1 }, mailLastAttemptAt: new Date() } }).catch(() => undefined);
    }
  }
}

/**
 * Az elakadt levelek újraküldése növekvő várakozással.
 *  - FAILED: a korábbi kísérlet hibára futott;
 *  - PENDING, de több mint 5 perce: a küldés el sem indult (pl. a szerver közben újraindult).
 * Az értesítés és az ügyfélnek szóló visszaigazolás egyaránt újrapróbálkozik. Új beküldéskor és az admin megnyitásakor fut.
 */
export async function retryFailedNotifications(now = new Date()): Promise<number> {
  const stuck = new Date(now.getTime() - 5 * 60_000);
  const candidates = await db.quoteRequest.findMany({
    where: {
      status: { not: "SPAM" },
      OR: [
        { notifyStatus: "FAILED", notifyAttempts: { lt: MAX_MAIL_ATTEMPTS } },
        { notifyStatus: "PENDING", createdAt: { lt: stuck } },
        { customerMail: "FAILED", customerAttempts: { lt: MAX_MAIL_ATTEMPTS } },
        { customerMail: "PENDING", createdAt: { lt: stuck } },
      ],
    },
    include: { photos: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  let tried = 0;
  for (const q of candidates) {
    if (!retryDue(Math.max(q.notifyAttempts, q.customerAttempts), q.mailLastAttemptAt, now)) continue;
    await sendQuoteMails(q);
    tried++;
  }
  return tried;
}

/** Hány kérésről NEM ment ki értesítés (az admin figyelmeztetéséhez). */
export async function undeliveredNotificationCount(): Promise<number> {
  return db.quoteRequest.count({ where: { status: { not: "SPAM" }, notifyStatus: "FAILED" } });
}

/** Félbehagyott kitöltések fotóinak törlése (48 óra után) – nem maradhat gazdátlan személyes adat. */
export async function cleanupOrphanPhotos(now = new Date()): Promise<number> {
  const stale = await db.quotePhoto.findMany({ where: { quoteId: null, createdAt: { lt: new Date(now.getTime() - 48 * 3600 * 1000) } }, take: 100 });
  for (const p of stale) await deleteStoredImage(p);
  if (stale.length) await db.quotePhoto.deleteMany({ where: { id: { in: stale.map((p) => p.id) } } });
  return stale.length;
}

export async function deleteQuote(id: string): Promise<void> {
  const q = await db.quoteRequest.findUnique({ where: { id }, include: { photos: true } });
  if (!q) return;
  for (const p of q.photos) await deleteStoredImage(p);
  await db.quoteRequest.delete({ where: { id } });
  log.info("ajánlatkérés törölve", { reference: q.reference });
}

/** A megőrzési idő vége egy adott beérkezési dátumhoz (naptári hónapokban számolva). */
export function retentionCutoff(months: number, now = new Date()): Date {
  const d = new Date(now);
  d.setMonth(d.getMonth() - months);
  return d;
}

/**
 * A megőrzési időn túli ajánlatkérések törlése a fotóikkal együtt (QUOTE_RETENTION_MONTHS).
 * A „Megrendelte” állapotú kérések megmaradnak: ott szerződés jött létre, a megőrzésre más szabály vonatkozik –
 * ezeket az adminból kell kézzel törölni, amikor már nincs rájuk szükség.
 */
export async function purgeExpiredQuotes(now = new Date()): Promise<number> {
  const months = retentionMonths();
  if (months === null) return 0;
  const expired = await db.quoteRequest.findMany({ where: { createdAt: { lt: retentionCutoff(months, now) }, status: { not: "WON" } }, select: { id: true }, take: 50 });
  for (const q of expired) await deleteQuote(q.id);
  return expired.length;
}
