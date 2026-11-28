"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import { setIntegrationMode, setIntegrationPrimary } from "@/server/services/admin/integrations";

export async function integrationModeAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("integrations:write");
    const d = z.object({ id: z.string().min(1), mode: z.string().min(1, "Válasszon üzemmódot.") }).parse(Object.fromEntries(form));
    await setIntegrationMode(d.id, d.mode, user.id); // LIVE: szerveroldalon mindig elutasítva
    revalidatePath("/admin/integraciok");
  }, "Üzemmód mentve.");
}

export async function integrationPrimaryAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("integrations:write");
    await setIntegrationPrimary(z.string().min(1).parse(form.get("id")), user.id);
    revalidatePath("/admin/integraciok");
  }, "Elsődleges szolgáltató beállítva.");
}
