import { NextResponse } from "next/server";
import { isAdmin } from "@/server/admin-auth";
import { db } from "@/server/db";
import { objectStore } from "@/server/storage";

/** A feltöltött fotók privátak: csak bejelentkezett admin kapja meg őket. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return new NextResponse("Nincs jogosultság.", { status: 401 });
  const { id } = await params;
  const photo = await db.quotePhoto.findUnique({ where: { id } });
  if (!photo) return new NextResponse("Nincs ilyen fotó.", { status: 404 });
  const thumb = new URL(req.url).searchParams.get("meret") === "kicsi";
  const body = await objectStore().get(thumb ? photo.thumbKey : photo.storageKey);
  return new NextResponse(new Uint8Array(body), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
