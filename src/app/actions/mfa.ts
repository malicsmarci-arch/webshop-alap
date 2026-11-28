"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/server/auth/guards";
import { getSessionContext } from "@/server/auth/session";
import { confirmEnrollment, regenerateRecoveryCodes, verifySecondFactor } from "@/server/auth/mfa";
import { toErrorResult, UserError, type ActionResult } from "@/server/errors";

function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/admin";
}

const codeSchema = z.object({ code: z.string().trim().min(6, "Adja meg a kódot.").max(20, "Adja meg a kódot."), next: z.string().max(200).optional() });

async function staffSession() {
  const user = await requireUser();
  const ctx = await getSessionContext();
  if (user.kind !== "STAFF" || !ctx) throw new UserError("Ez a lépés csak munkatársi fiókhoz tartozik.");
  return { user, ctx };
}

/** Beállítás megerősítése: a hitelesítő alkalmazás első kódjával. Az egyszer megjelenő helyreállító kódokat adja vissza. */
export async function confirmMfaEnrollmentAction(_: unknown, form: FormData): Promise<ActionResult<{ recoveryCodes: string[]; next: string }>> {
  try {
    const { code, next } = codeSchema.parse(Object.fromEntries(form));
    const { user, ctx } = await staffSession();
    const recoveryCodes = await confirmEnrollment(user.id, ctx.sessionId, code);
    return { ok: true, data: { recoveryCodes, next: safeNext(next) } };
  } catch (e) {
    return toErrorResult(e);
  }
}

/** Belépés második lépése: TOTP-kód vagy helyreállító kód. */
export async function verifyMfaAction(_: unknown, form: FormData): Promise<ActionResult<{ remainingRecoveryCodes?: number }>> {
  let target = "/admin";
  try {
    const { code, next } = codeSchema.parse(Object.fromEntries(form));
    const { user, ctx } = await staffSession();
    const r = await verifySecondFactor(user.id, ctx.sessionId, code);
    target = safeNext(next);
    if (r.usedRecoveryCode && (r.remainingRecoveryCodes ?? 0) <= 3) target = "/admin/biztonsag?keves-kod=1";
  } catch (e) {
    return toErrorResult(e);
  }
  redirect(target);
}

/** Új helyreállító kódok – csak igazolt munkatársi munkamenetből. */
export async function regenerateRecoveryCodesAction(): Promise<ActionResult<{ recoveryCodes: string[] }>> {
  try {
    const { user, ctx } = await staffSession();
    if (!ctx.mfa.enabled || !ctx.mfa.verified) throw new UserError("Előbb igazolja magát a második faktorral.");
    return { ok: true, data: { recoveryCodes: await regenerateRecoveryCodes(user.id) } };
  } catch (e) {
    return toErrorResult(e);
  }
}
