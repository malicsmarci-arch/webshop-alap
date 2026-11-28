import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { hasPerm } from "@/server/auth/guards";
import { saveImage } from "@/server/uploads";
import { statusOf, toErrorResult } from "@/server/errors";
import { enforce, RATE_RULES } from "@/server/rate-limit";

/**
 * Képfeltöltés munkatársaknak: termékfotó (PRODUCT_IMAGE – nyilvános) vagy dokumentumkép (DOCUMENT – privát).
 * Vendég és vásárló nem tölthet fel. A termékadminban a „Képek” szakasz a szerveroldali akciót használja;
 * ez a végpont más felületekhez (pl. tartalomszerkesztő) érhető el.
 */
export async function POST(req: Request) {
  try {
    await enforce(RATE_RULES.upload);
    const user = await getCurrentUser();
    const form = await req.formData();
    const file = form.get("file");
    const purpose = String(form.get("purpose") ?? "PRODUCT_IMAGE") === "DOCUMENT" ? "DOCUMENT" : "PRODUCT_IMAGE";
    if (!(file instanceof File)) return NextResponse.json({ error: "Hiányzó fájl." }, { status: 400 });
    const allowed = purpose === "PRODUCT_IMAGE" ? hasPerm(user, "products:write") : hasPerm(user, "products:write") || hasPerm(user, "partners:approve");
    if (!user || !allowed) return NextResponse.json({ error: "Nincs jogosultság." }, { status: 403 });
    const up = await saveImage(file, purpose, { userId: user.id });
    return NextResponse.json({ id: up.id, url: `/api/uploads/${up.id}`, width: up.width, height: up.height });
  } catch (e) {
    return NextResponse.json({ error: toErrorResult(e).error }, { status: statusOf(e) });
  }
}
