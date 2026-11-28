"use server";
import { revalidatePath } from "next/cache";
import { requirePartner } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import { addMember, changeMemberRole, quickOrder, removeMember, updateCompany } from "@/server/services/partner";

/** Gyorsrendelés: a szerepkört a requirePartner("order") és a szolgáltatás is ellenőrzi (VIEWER nem rendelhet). */
export async function quickOrderAction(_: unknown, form: FormData): Promise<ActionResult<{ added: Array<{ sku: string; name: string; quantity: number }> }>> {
  return safe(async () => {
    const ctx = await requirePartner("order");
    const skus = form.getAll("sku").map((v) => String(v).trim());
    const qtys = form.getAll("quantity").map((v) => String(v).trim());
    const lines = skus.map((sku, i) => ({ sku, quantity: qtys[i] ?? "" })).filter((l) => l.sku || l.quantity);
    const res = await quickOrder(ctx, { lines });
    revalidatePath("/kosar");
    revalidatePath("/partner", "layout");
    return res;
  });
}

export async function addMemberAction(_: unknown, form: FormData): Promise<ActionResult<{ email: string; tempPassword: string }>> {
  return safe(async () => {
    const ctx = await requirePartner("manage_members");
    const raw = { name: form.get("name"), email: form.get("email"), phone: form.get("phone") ?? "", role: form.get("role") };
    const r = await addMember(ctx, raw);
    revalidatePath("/partner/ugyintezok");
    return { email: String(raw.email).trim().toLowerCase(), tempPassword: r.tempPassword };
  });
}

export async function changeMemberRoleAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requirePartner("manage_members");
    await changeMemberRole(ctx, String(form.get("memberId") ?? ""), form.get("role"));
    revalidatePath("/partner/ugyintezok");
  }, "Szerepkör módosítva.");
}

export async function removeMemberAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requirePartner("manage_members");
    await removeMember(ctx, String(form.get("memberId") ?? ""));
    revalidatePath("/partner/ugyintezok");
  }, "Ügyintéző eltávolítva.");
}

export async function updateCompanyAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requirePartner("edit_company");
    const s = (k: string) => String(form.get(k) ?? "");
    await updateCompany(ctx, { companyName: s("companyName"), euVatNumber: s("euVatNumber"), registrationNumber: s("registrationNumber"), website: s("website"), billing: { postalCode: s("postalCode"), city: s("city"), street: s("street") } });
    revalidatePath("/partner", "layout");
  }, "Cégadatok mentve.");
}
