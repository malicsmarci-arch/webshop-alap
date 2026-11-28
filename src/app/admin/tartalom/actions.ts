"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import { deleteContent, saveContent, setPublished } from "@/server/services/admin/content";

/** Szakmai magyarázó szöveg kivétele csak „claims:verify” jogosultsággal (OWNER/ADMIN). */
function educational(user: Awaited<ReturnType<typeof requireStaff>>, form: FormData) {
  return form.get("allowEducational") === "on" && hasPerm(user, "claims:verify");
}

const refresh = (id?: string) => {
  revalidatePath("/admin/tartalom");
  revalidatePath("/admin/marketing/seo");
  if (id) revalidatePath(`/admin/tartalom/${id}`);
};

export async function createContentAction(_: unknown, form: FormData): Promise<ActionResult> {
  let id: string | null = null;
  const res = await safe(async () => {
    const user = await requireStaff("content:write");
    const r = await saveContent(Object.fromEntries(form), user.id, undefined, { allowEducational: educational(user, form) });
    id = r.page.id;
    refresh();
  });
  if (res.ok && id) redirect(`/admin/tartalom/${id}?letrehozva=1`);
  return res;
}

export async function updateContentAction(_: unknown, form: FormData): Promise<ActionResult<{ warnings: string[] }>> {
  return safe(async () => {
    const user = await requireStaff("content:write");
    const id = z.string().min(1).parse(form.get("id"));
    const r = await saveContent(Object.fromEntries(form), user.id, id, { allowEducational: educational(user, form) });
    refresh(id);
    return { warnings: r.warnings };
  }, "Oldal mentve.");
}

export async function publishContentAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("content:write");
    const d = z.object({ id: z.string().min(1), publish: z.enum(["1", "0"]) }).parse(Object.fromEntries(form));
    await setPublished(d.id, d.publish === "1", user.id, { allowEducational: educational(user, form) });
    refresh(d.id);
  }, "Publikálási állapot módosítva.");
}

export async function deleteContentAction(_: unknown, form: FormData): Promise<ActionResult> {
  const res = await safe(async () => {
    const user = await requireStaff("content:write");
    await deleteContent(z.string().min(1).parse(form.get("id")), user.id);
    refresh();
  });
  if (res.ok) redirect("/admin/tartalom");
  return res;
}
