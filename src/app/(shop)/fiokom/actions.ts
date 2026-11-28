"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import { deleteAddress, requestAccountDeletion, saveAddress, setDefaultAddress, updateProfile } from "@/server/services/account";

const bool = (v: FormDataEntryValue | null) => v === "on" || v === "true";

export async function updateProfileAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const u = await requireUser();
    await updateProfile(u.id, { name: form.get("name"), phone: form.get("phone") ?? "", marketingOptIn: bool(form.get("marketingOptIn")) });
    revalidatePath("/fiokom", "layout");
  }, "Profil mentve.");
}

export async function saveAddressAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const u = await requireUser();
    const raw = Object.fromEntries(form);
    await saveAddress(u.id, { ...raw, isDefault: bool(form.get("isDefault")) });
    revalidatePath("/fiokom/cimek");
  }, "Cím mentve.");
}

export async function deleteAddressAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const u = await requireUser();
    await deleteAddress(u.id, String(form.get("id") ?? ""));
    revalidatePath("/fiokom/cimek");
  }, "Cím törölve.");
}

export async function setDefaultAddressAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const u = await requireUser();
    await setDefaultAddress(u.id, String(form.get("id") ?? ""));
    revalidatePath("/fiokom/cimek");
  }, "Alapértelmezett cím beállítva.");
}

export async function requestDeletionAction(_: unknown, form: FormData): Promise<ActionResult<{ alreadyRequested: boolean }>> {
  return safe(async () => {
    const u = await requireUser();
    const r = await requestAccountDeletion(u.id, { reason: form.get("reason") ?? "", confirm: bool(form.get("confirm")) });
    revalidatePath("/fiokom/profil");
    return { alreadyRequested: r.alreadyRequested };
  }, "Törlési kérelmét rögzítettük.");
}
