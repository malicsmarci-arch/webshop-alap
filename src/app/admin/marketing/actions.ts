"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import { createCoupon, deleteCoupon, deleteSeoOverride, setCouponActive, updateCoupon, upsertSeoOverride } from "@/server/services/admin/marketing";

/** Űrlap → kupon nyers adat (dátum: kezdés a nap elején, lejárat a nap végén, helyi idő szerint). */
function couponRaw(form: FormData) {
  const o = Object.fromEntries(form) as Record<string, unknown>;
  const day = (v: unknown, end: boolean) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T${end ? "23:59:59" : "00:00:00"}` : v);
  return { ...o, validFrom: day(o.validFrom, false), validUntil: day(o.validUntil, true), categoryIds: form.getAll("categoryIds").map(String).filter(Boolean) };
}

const refreshCoupons = (id?: string) => {
  revalidatePath("/admin/marketing");
  if (id) revalidatePath(`/admin/marketing/kuponok/${id}`);
};

export async function createCouponAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("marketing:write");
    await createCoupon(couponRaw(form), user.id);
    refreshCoupons();
  }, "Kupon létrehozva.");
}

export async function updateCouponAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("marketing:write");
    const id = z.string().min(1).parse(form.get("id"));
    await updateCoupon(id, couponRaw(form), user.id);
    refreshCoupons(id);
  }, "Kupon mentve.");
}

export async function toggleCouponAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("marketing:write");
    const d = z.object({ id: z.string().min(1), active: z.enum(["1", "0"]) }).parse(Object.fromEntries(form));
    await setCouponActive(d.id, d.active === "1", user.id);
    refreshCoupons(d.id);
  });
}

export async function deleteCouponAction(_: unknown, form: FormData): Promise<ActionResult> {
  const res = await safe(async () => {
    const user = await requireStaff("marketing:write");
    await deleteCoupon(z.string().min(1).parse(form.get("id")), user.id);
    refreshCoupons();
  });
  if (res.ok) redirect("/admin/marketing");
  return res;
}

export async function seoOverrideAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("marketing:write");
    const id = (form.get("id") as string | null) || undefined;
    await upsertSeoOverride(Object.fromEntries(form), user.id, id);
    revalidatePath("/admin/marketing/seo");
  }, "SEO-felülírás mentve.");
}

export async function deleteSeoOverrideAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("marketing:write");
    await deleteSeoOverride(z.string().min(1).parse(form.get("id")), user.id);
    revalidatePath("/admin/marketing/seo");
  }, "Felülírás törölve.");
}
