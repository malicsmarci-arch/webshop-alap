import { db } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { hasPerm, partnerContextOf } from "@/server/auth/guards";
import { readUpload } from "@/server/uploads";

/**
 * Feltöltött fájl kiszolgálása.
 * - Termékfotó (PRODUCT_IMAGE): nyilvános, gyorsítótárazható.
 * - Dokumentum (DOCUMENT): csak a feltöltőnek, a hivatkozó partnercégnek vagy jogosult munkatársnak.
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const up = await db.upload.findUnique({ where: { id }, include: { partnerDocuments: { select: { businessAccountId: true } } } });
  if (!up) return new Response("Nem található", { status: 404 });
  if (up.purpose !== "PRODUCT_IMAGE") {
    const user = await getCurrentUser();
    const pc = partnerContextOf(user);
    const allowed =
      (user && up.ownerId === user.id) ||
      hasPerm(user, "products:read") ||
      hasPerm(user, "partners:read") ||
      (pc && up.partnerDocuments.some((d) => d.businessAccountId === pc.businessAccountId));
    if (!allowed) return new Response("Nem található", { status: 404 });
  }
  const buf = await readUpload(up.storageKey);
  const cache = up.purpose === "PRODUCT_IMAGE" ? "public, max-age=86400" : "private, max-age=3600";
  return new Response(new Uint8Array(buf), { headers: { "content-type": up.mimeType, "cache-control": cache, "x-content-type-options": "nosniff" } });
}
