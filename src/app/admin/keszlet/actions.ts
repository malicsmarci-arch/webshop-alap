"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { staffAction } from "@/server/services/admin/ops-action";
import { formObject, zId, zInt, zNullInt, zReqText } from "@/server/services/admin/ops-forms";
import { adjustStock, setReorderPoint } from "@/server/services/admin/stock";

const revalidate = (variantId?: string) => {
  revalidatePath("/admin/keszlet");
  if (variantId) revalidatePath(`/admin/keszlet/${variantId}`);
};

export async function adjustStockAction(_: unknown, form: FormData) {
  return staffAction("inventory:write", async (u) => {
    const raw = formObject(form);
    const data = z.object({
      variantId: zId,
      type: z.enum(["ADJUSTMENT", "SCRAP", "RETURN"]),
      qty: zInt(-100_000, 100_000),
      reason: zReqText(300, "Az indoklás megadása kötelező."),
      unitCostNet: zNullInt(0, 10_000_000),
    }).parse(raw);
    await adjustStock(u.id, data);
    revalidate(data.variantId);
  }, "Készletmozgás rögzítve.");
}

export async function setReorderPointAction(_: unknown, form: FormData) {
  return staffAction("inventory:write", async (u) => {
    const raw = formObject(form);
    const data = z.object({ variantId: zId, reorderPoint: zNullInt(0, 100_000) }).parse(raw);
    await setReorderPoint(u.id, data.variantId, data.reorderPoint);
    revalidate(data.variantId);
  }, "Újrarendelési pont mentve.");
}
