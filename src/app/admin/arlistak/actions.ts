"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import { requiredInt } from "@/server/services/admin/util";
import { createPriceList, deletePriceList, deletePriceListEntry, priceListSchema, setCategoryDiscounts, updatePriceList, upsertPriceListEntry } from "@/server/services/admin/pricelists";

const refresh = (id?: string) => {
  revalidatePath("/admin/arlistak");
  if (id) revalidatePath(`/admin/arlistak/${id}`);
};

export async function createPriceListAction(_: unknown, form: FormData): Promise<ActionResult> {
  let id: string | null = null;
  const res = await safe(async () => {
    const user = await requireStaff("pricing:write");
    const d = priceListSchema.parse(Object.fromEntries(form));
    id = (await createPriceList(d, user.id)).id;
    refresh();
  });
  if (res.ok && id) redirect(`/admin/arlistak/${id}`);
  return res;
}

export async function updatePriceListAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("pricing:write");
    const id = z.string().min(1).parse(form.get("id"));
    await updatePriceList(id, priceListSchema.parse(Object.fromEntries(form)), user.id);
    refresh(id);
  }, "Árlista mentve.");
}

export async function deletePriceListAction(_: unknown, form: FormData): Promise<ActionResult> {
  const res = await safe(async () => {
    const user = await requireStaff("pricing:write");
    await deletePriceList(z.string().min(1).parse(form.get("id")), user.id);
    refresh();
  });
  if (res.ok) redirect("/admin/arlistak");
  return res;
}

export async function categoryDiscountsAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("pricing:write");
    const id = z.string().min(1).parse(form.get("id"));
    const discounts: Record<string, number> = {};
    for (const [k, v] of form.entries()) {
      if (!k.startsWith("cat_")) continue;
      const s = String(v).trim().replace(",", ".");
      if (s === "") continue;
      const n = Number(s);
      if (!Number.isFinite(n)) throw new z.ZodError([{ code: "custom", path: [k], message: "Számot adjon meg." }]);
      discounts[k.slice(4)] = n;
    }
    await setCategoryDiscounts(id, discounts, user.id);
    refresh(id);
  }, "Kategória-kedvezmények mentve.");
}

export async function upsertEntryAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("pricing:write");
    const d = z.object({ id: z.string().min(1), sku: z.string().trim().min(3, "Adja meg a cikkszámot."), priceNet: requiredInt(1, 10_000_000, "Adjon meg összeget (egész forint).") }).parse(Object.fromEntries(form));
    await upsertPriceListEntry(d.id, { sku: d.sku, priceNet: d.priceNet }, user.id);
    refresh(d.id);
  }, "Tételes ár mentve.");
}

export async function deleteEntryAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("pricing:write");
    const plId = await deletePriceListEntry(z.string().min(1).parse(form.get("entryId")), user.id);
    refresh(plId);
  }, "Tétel törölve.");
}
