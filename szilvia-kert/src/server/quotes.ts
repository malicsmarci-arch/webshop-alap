import "server-only";
import { randomInt } from "node:crypto";
import type { QuoteRequest, QuotePhoto } from "@prisma/client";
import { SITE } from "@/config/site";
import { CONSENT_VERSION, contactPreferenceLabel, frequencyLabel, gardenSizeLabel, normalizePhone, serviceLabel, type QuoteInput } from "@/lib/quote";
import { db } from "./db";
import { renderMail, sendMail } from "./email";
import { siteUrl } from "./env";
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
export async function createQuote(input: QuoteInput, suspicious = false): Promise<QuoteWithPhotos> {
  const quote = await db.$transaction(async (tx) => {
    const created = await tx.quoteRequest.create({
      data: {
        reference: newReference(),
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

/** Értesítés Szilviának (a fotókkal csatolmányként) és visszaigazolás az érdeklődőnek. Hiba esetén később újrapróbálható. */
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
        await db.quoteRequest.update({ where: { id: q.id }, data: { notifyStatus: r === "sent" ? "SENT" : "SKIPPED", notifyAttempts: { increment: 1 } } });
      }
    } catch (e) {
      log.error("értesítő e-mail sikertelen", { reference: q.reference, error: e });
      await db.quoteRequest.update({ where: { id: q.id }, data: { notifyStatus: "FAILED", notifyAttempts: { increment: 1 } } }).catch(() => undefined);
    }
  }
  if (q.email && q.customerMail === "PENDING") {
    try {
      const { html, text } = renderMail({
        heading: "Megkaptam az ajánlatkérését",
        intro: `Kedves ${q.name}!`,
        paragraphs: [
          "Köszönöm, hogy megkeresett. Átnézem, amit írt, és a megadott elérhetőségen jelentkezem.",
          `Ha telefonon keresne, erre az azonosítóra hivatkozhat: ${q.reference}.`,
          `Amit elküldött: ${q.services.map(serviceLabel).join(", ")} – ${q.settlement}${q.photos.length ? `, ${q.photos.length} fotóval` : ""}.`,
          `Üdvözlettel: ${SITE.owner}`,
        ],
      });
      const r = await sendMail({ to: q.email, subject: "Megkaptam az ajánlatkérését", html, text, replyTo: notifyTo, idempotencyKey: `customer-${q.id}` });
      await db.quoteRequest.update({ where: { id: q.id }, data: { customerMail: r === "sent" ? "SENT" : "SKIPPED" } });
    } catch (e) {
      log.error("visszaigazoló e-mail sikertelen", { reference: q.reference, error: e });
      await db.quoteRequest.update({ where: { id: q.id }, data: { customerMail: "FAILED" } }).catch(() => undefined);
    }
  }
}

/** A korábban sikertelen értesítések újraküldése (legfeljebb 5 próbálkozás kérésenként). */
export async function retryFailedNotifications(): Promise<void> {
  const failed = await db.quoteRequest.findMany({ where: { notifyStatus: "FAILED", notifyAttempts: { lt: 5 } }, include: { photos: true }, take: 5 });
  for (const q of failed) await sendQuoteMails(q);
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
