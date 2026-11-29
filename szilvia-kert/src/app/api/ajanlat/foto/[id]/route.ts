import { NextResponse } from "next/server";
import { API_HEADERS, apiGuard } from "@/server/api-guard";
import { db } from "@/server/db";
import { deleteStoredImage } from "@/server/images";
import { hit, clientIp, RATE_RULES } from "@/server/rate-limit";
import { objectStore } from "@/server/storage";

/** Még el nem küldött fotó eltávolítása – csak a kitöltés saját azonosítójával (draftToken). */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = apiGuard(req);
  if (denied) return denied;
  const { id } = await params;
  const draftToken = req.headers.get("x-draft-token") ?? "";
  const photo = await db.quotePhoto.findFirst({ where: { id, draftToken, quoteId: null } });
  if (!photo) return NextResponse.json({ ok: true }, { headers: API_HEADERS });
  await deleteStoredImage(photo);
  await db.quotePhoto.delete({ where: { id: photo.id } });
  return NextResponse.json({ ok: true }, { headers: API_HEADERS });
}

/**
 * A saját, még el nem küldött fotó előnézete (kis kép) – kizárólag a kitöltés azonosítójával.
 * Elküldés után a fotó innen már nem érhető el, csak az adminból.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = apiGuard(req);
  if (denied) return denied;
  if (!(await hit(RATE_RULES.photoRead, await clientIp())).ok) return new NextResponse(null, { status: 429 });
  const { id } = await params;
  const draftToken = req.headers.get("x-draft-token") ?? "";
  const photo = draftToken ? await db.quotePhoto.findFirst({ where: { id, draftToken, quoteId: null } }) : null;
  if (!photo) return new NextResponse(null, { status: 404 });
  const body = await objectStore().get(photo.thumbKey);
  return new NextResponse(new Uint8Array(body), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow" } });
}
