"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { QuoteStatus } from "@prisma/client";
import { adminEnabled, endAdminSession, passwordMatches, requireAdmin, startAdminSession } from "@/server/admin-auth";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { deleteQuote } from "@/server/quotes";
import { clientIp, GLOBAL_SUBJECT, hit, peek, RATE_RULES } from "@/server/rate-limit";

const STATUSES: QuoteStatus[] = ["NEW", "CONTACTED", "QUOTED", "WON", "LOST", "SPAM"];

export async function loginAction(_prev: { error: string } | null, form: FormData): Promise<{ error: string } | null> {
  if (!adminEnabled()) return { error: "Az admin nincs beállítva (ADMIN_PASSWORD, SESSION_SECRET)." };
  const ip = await clientIp();
  // IP szerinti ÉS IP-független korlát: az utóbbit IP-cserével (hamisított fejléccel) sem lehet megkerülni
  if (!(await peek(RATE_RULES.adminLoginFail, ip)) || !(await peek(RATE_RULES.adminLoginFailGlobal, GLOBAL_SUBJECT))) return { error: "Túl sok hibás próbálkozás. Próbálja újra negyedóra múlva." };
  if (!passwordMatches(String(form.get("password") ?? ""))) {
    await hit(RATE_RULES.adminLoginFail, ip);
    await hit(RATE_RULES.adminLoginFailGlobal, GLOBAL_SUBJECT);
    log.warn("sikertelen admin belépés", { ip });
    return { error: "Hibás jelszó." };
  }
  await startAdminSession();
  redirect("/admin");
}

export async function logoutAction() {
  await endAdminSession();
  redirect("/admin/belepes");
}

export async function updateQuoteAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "") as QuoteStatus;
  const adminNote = String(form.get("adminNote") ?? "").slice(0, 4000);
  if (!STATUSES.includes(status)) return;
  await db.quoteRequest.update({ where: { id }, data: { status, adminNote: adminNote || null } });
  revalidatePath("/admin");
  redirect(`/admin/ajanlat/${id}?mentve=1`);
}

export async function deleteQuoteAction(form: FormData) {
  await requireAdmin();
  if (form.get("confirm") !== "on") return;
  await deleteQuote(String(form.get("id") ?? ""));
  revalidatePath("/admin");
  redirect("/admin");
}
