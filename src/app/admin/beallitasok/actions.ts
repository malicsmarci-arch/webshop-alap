"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import {
  deleteShippingRate, deleteShippingZone, saveSetting, saveShippingRate, saveShippingZone, updateShippingMethod,
} from "@/server/services/admin/settings";

const idOf = (form: FormData) => (form.get("id") as string | null) || undefined;
const refresh = () => revalidatePath("/admin/beallitasok");

export async function shippingMethodAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("settings:write");
    await updateShippingMethod(z.string().min(1).parse(form.get("id")), Object.fromEntries(form), user.id);
    refresh();
  }, "Szállítási mód mentve.");
}

export async function shippingZoneAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("settings:write");
    await saveShippingZone(Object.fromEntries(form), user.id, idOf(form));
    refresh();
  }, "Zóna mentve.");
}

export async function deleteShippingZoneAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("settings:write");
    await deleteShippingZone(z.string().min(1).parse(form.get("id")), user.id);
    refresh();
  }, "Zóna törölve.");
}

export async function shippingRateAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("settings:write");
    await saveShippingRate(Object.fromEntries(form), user.id, idOf(form));
    refresh();
  }, "Tarifa mentve.");
}

export async function deleteShippingRateAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("settings:write");
    await deleteShippingRate(z.string().min(1).parse(form.get("id")), user.id);
    refresh();
  }, "Tarifa törölve.");
}

export async function settingAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("settings:write");
    const d = z.object({ key: z.string().min(1).max(100), value: z.string().max(2000), isPlaceholder: z.string().optional() }).parse(Object.fromEntries(form));
    await saveSetting(d.key, d.value, d.isPlaceholder === "on", user.id);
    refresh();
  }, "Beállítás mentve.");
}
