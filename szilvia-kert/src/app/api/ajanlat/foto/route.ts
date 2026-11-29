import { NextResponse } from "next/server";
import { PHOTO_RULES } from "@/lib/quote";
import { API_HEADERS, apiGuard } from "@/server/api-guard";
import { parseFormData, readBodyLimited } from "@/server/body";
import { db } from "@/server/db";
import { publicError, UserError } from "@/server/errors";
import { processAndStoreImage } from "@/server/images";
import { log } from "@/server/log";
import { enforce, enforceGlobal, RATE_RULES } from "@/server/rate-limit";

const TOKEN = /^[A-Za-z0-9-]{16,64}$/;

/** Egy kertfotó feltöltése az űrlap kitöltése közben. A válasz azonosítóját az elküldéskor hivatkozza az űrlap. */
export async function POST(req: Request) {
  const denied = apiGuard(req);
  if (denied) return denied;
  try {
    await enforce(RATE_RULES.photoUpload);
    await enforceGlobal(RATE_RULES.photoUploadGlobal);
    // adatfolyamként, kemény korláttal olvasunk – túlméretes törzs nem kerülhet a memóriába
    const body = await readBodyLimited(req, PHOTO_RULES.maxUploadBytes + 200_000, "Ez a kép túl nagy (legfeljebb 8 MB tölthető fel).");
    const form = await parseFormData(body, req.headers.get("content-type"));
    const file = form.get("file");
    const draftToken = String(form.get("draftToken") ?? "");
    if (!TOKEN.test(draftToken)) throw new UserError("Hibás kérés.", "bad_request");
    if (!(file instanceof File)) throw new UserError("Nem érkezett fájl.", "empty");
    const count = await db.quotePhoto.count({ where: { draftToken, quoteId: null } });
    if (count >= PHOTO_RULES.maxCount) throw new UserError(`Legfeljebb ${PHOTO_RULES.maxCount} fotó csatolható.`, "too_many");
    const stored = await processAndStoreImage(Buffer.from(await file.arrayBuffer()));
    const photo = await db.quotePhoto.create({ data: { draftToken, ...stored, originalName: file.name?.slice(0, 120) || null } });
    return NextResponse.json({ id: photo.id, width: photo.width, height: photo.height }, { headers: API_HEADERS });
  } catch (e) {
    const p = publicError(e);
    if (p.status >= 500) log.error("fotófeltöltés sikertelen", { error: e });
    if (p.code === "incomplete") log.warn("csonka feltöltés érkezett");
    return NextResponse.json({ error: p.status >= 500 ? "A feltöltés most nem sikerült. Próbálja újra." : p.error, code: p.code }, { status: p.status, headers: API_HEADERS });
  }
}

/**
 * A folyamatban lévő kitöltés (draftToken) még el nem küldött fotóinak listája – az oldal újratöltése után
 * ebből állítja vissza az űrlap a csatolt képeket. A token a fejlécben utazik, nem a címben (nem kerül naplóba).
 */
export async function GET(req: Request) {
  const denied = apiGuard(req);
  if (denied) return denied;
  try {
    await enforce(RATE_RULES.photoRead);
    const draftToken = req.headers.get("x-draft-token") ?? "";
    if (!TOKEN.test(draftToken)) throw new UserError("Hibás kérés.", "bad_request");
    const photos = await db.quotePhoto.findMany({ where: { draftToken, quoteId: null }, orderBy: { createdAt: "asc" }, take: PHOTO_RULES.maxCount, select: { id: true, originalName: true } });
    return NextResponse.json({ photos: photos.map((p) => ({ id: p.id, name: p.originalName ?? "fotó" })) }, { headers: API_HEADERS });
  } catch (e) {
    const p = publicError(e);
    return NextResponse.json({ error: p.error, code: p.code }, { status: p.status, headers: API_HEADERS });
  }
}
