import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { deleteStoredImage } from "@/server/images";

/** Még el nem küldött fotó eltávolítása – csak a kitöltés saját azonosítójával (draftToken). */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const draftToken = req.headers.get("x-draft-token") ?? "";
  const photo = await db.quotePhoto.findFirst({ where: { id, draftToken, quoteId: null } });
  if (!photo) return NextResponse.json({ ok: true });
  await deleteStoredImage(photo);
  await db.quotePhoto.delete({ where: { id: photo.id } });
  return NextResponse.json({ ok: true });
}
