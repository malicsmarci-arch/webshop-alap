"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import { changeReturnStatus, createReturn, updateResolution } from "@/server/services/admin/returns";

const STATUSES = ["REQUESTED", "APPROVED", "REJECTED", "RECEIVED", "REFUNDED", "RESOLVED"] as const;

export async function createReturnAction(_: unknown, form: FormData): Promise<ActionResult> {
  let newId: string | null = null;
  const res = await safe(async () => {
    const user = await requireStaff("returns:write");
    const d = z
      .object({ orderNumber: z.string().trim().min(3, "Adja meg a rendelésszámot."), type: z.enum(["RETURN", "COMPLAINT"], { errorMap: () => ({ message: "Válasszon típust." }) }), reason: z.string().trim().min(5, "Legalább 5 karakter.").max(2000) })
      .parse(Object.fromEntries(form));
    const items = [...form.entries()]
      .filter(([k, v]) => k.startsWith("qty_") && String(v).trim() !== "" && Number(v) > 0)
      .map(([k, v]) => ({ orderItemId: k.slice(4), quantity: Number(v) }));
    const r = await createReturn({ ...d, items }, user.id);
    newId = r.id;
    revalidatePath("/admin/visszaru");
  });
  if (res.ok && newId) redirect(`/admin/visszaru/${newId}`);
  return res;
}

export async function changeReturnStatusAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("returns:write");
    const d = z
      .object({
        id: z.string().min(1),
        to: z.enum(STATUSES, { errorMap: () => ({ message: "Válasszon állapotot." }) }),
        resolution: z.string().max(2000).optional(),
        stockAction: z.enum(["none", "RETURN", "SCRAP"]).default("none"),
        notify: z.string().optional(),
      })
      .parse(Object.fromEntries(form));
    await changeReturnStatus(d.id, d.to, user.id, { resolution: d.resolution, stockAction: d.stockAction, notifyCustomer: d.notify === "on" });
    revalidatePath("/admin/visszaru");
    revalidatePath(`/admin/visszaru/${d.id}`);
  }, "Állapot módosítva.");
}

export async function resolutionAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("returns:write");
    const d = z.object({ id: z.string().min(1), resolution: z.string().max(2000).default("") }).parse(Object.fromEntries(form));
    await updateResolution(d.id, d.resolution, user.id);
    revalidatePath(`/admin/visszaru/${d.id}`);
  }, "Megoldás mentve.");
}
