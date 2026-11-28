"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import { requiredInt } from "@/server/services/admin/util";
import { setPartnerStatus, updatePartnerCommercial, updatePartnerNotes } from "@/server/services/admin/partners";

const refresh = (id: string) => {
  revalidatePath("/admin/partnerek");
  revalidatePath(`/admin/partnerek/${id}`);
};

export async function partnerStatusAction(_: unknown, form: FormData): Promise<ActionResult<{ warnings?: string[] }>> {
  return safe(async () => {
    const user = await requireStaff("partners:approve");
    const d = z.object({ id: z.string().min(1), to: z.enum(["APPROVED", "REJECTED", "SUSPENDED"], { errorMap: () => ({ message: "Válasszon műveletet." }) }), reason: z.string().max(1000).optional() }).parse(Object.fromEntries(form));
    const r = await setPartnerStatus(d.id, d.to, user.id, d.reason);
    refresh(d.id);
    return { warnings: r.emailed === 0 ? ["A cégnek nincs aktív ügyintézője – értesítés nem készült."] : [] };
  }, "Állapot módosítva. Az értesítés a demó postafiókba került (nem ment ki).");
}

export async function partnerCommercialAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("pricing:write");
    const d = z
      .object({ id: z.string().min(1), priceListId: z.string().optional(), paymentTermsDays: requiredInt(0, 90) })
      .parse(Object.fromEntries(form));
    await updatePartnerCommercial(d.id, { priceListId: d.priceListId || null, paymentTermsDays: d.paymentTermsDays }, user.id);
    refresh(d.id);
  }, "Kereskedelmi feltételek mentve.");
}

export async function partnerNotesAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("partners:approve");
    const d = z.object({ id: z.string().min(1), notes: z.string().max(4000, "Legfeljebb 4000 karakter.").default("") }).parse(Object.fromEntries(form));
    await updatePartnerNotes(d.id, d.notes, user.id);
    refresh(d.id);
  }, "Megjegyzés mentve.");
}
