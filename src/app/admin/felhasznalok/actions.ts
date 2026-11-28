"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import { changeStaffRole, createStaffUser, resetStaffPassword, setStaffActive } from "@/server/services/admin/users";
import { resetMfaByAdmin } from "@/server/auth/mfa";
import type { FormPayload } from "@/components/admin/kit/action-form";

const ROLE = z.enum(["OWNER", "ADMIN", "SALES", "WAREHOUSE", "CONTENT"], { errorMap: () => ({ message: "Válasszon szerepkört." }) });

export async function createStaffAction(_: unknown, form: FormData): Promise<ActionResult<FormPayload>> {
  return safe(async () => {
    const user = await requireStaff("users:manage");
    const r = await createStaffUser(Object.fromEntries(form), user.id);
    revalidatePath("/admin/felhasznalok");
    return { reveal: { label: `Ideiglenes jelszó – ${r.email}`, value: r.temporaryPassword, note: "Csak most jelenik meg, a rendszer nem tárolja olvasható formában. Adja át biztonságos csatornán; első belépés után cseréltesse le." } };
  }, "Munkatárs létrehozva.");
}

export async function changeRoleAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("users:manage");
    const d = z.object({ id: z.string().min(1), role: ROLE }).parse(Object.fromEntries(form));
    await changeStaffRole(d.id, d.role, user.id);
    revalidatePath("/admin/felhasznalok");
  }, "Szerepkör módosítva – a munkatárs munkamenetei megszűntek.");
}

export async function setActiveAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("users:manage");
    const d = z.object({ id: z.string().min(1), active: z.enum(["1", "0"]) }).parse(Object.fromEntries(form));
    await setStaffActive(d.id, d.active === "1", user.id);
    revalidatePath("/admin/felhasznalok");
  }, "Fiók állapota módosítva.");
}

export async function resetPasswordAction(_: unknown, form: FormData): Promise<ActionResult<FormPayload>> {
  return safe(async () => {
    const user = await requireStaff("users:manage");
    const r = await resetStaffPassword(z.string().min(1).parse(form.get("id")), user.id);
    revalidatePath("/admin/felhasznalok");
    return { reveal: { label: `Új ideiglenes jelszó – ${r.email}`, value: r.temporaryPassword, note: "Csak most jelenik meg. A korábbi munkamenetek megszűntek." } };
  });
}

export async function resetMfaAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("users:manage");
    await resetMfaByAdmin(user.id, z.string().min(1).parse(form.get("id")));
    revalidatePath("/admin/felhasznalok");
  }, "A kétlépcsős belépés visszaállítva – a munkatárs munkamenetei megszűntek, következő belépéskor újra beállítja.");
}
