"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/server/db";
import { createSession, destroySession } from "@/server/auth/session";
import { hashPassword, passwordIssues, verifyPassword } from "@/server/auth/password";
import { toErrorResult, type ActionResult } from "@/server/errors";
import { CART_COOKIE } from "@/server/services/cart";
import { cookies } from "next/headers";
import { clientIp, enforce, hit, peek, reset, RATE_RULES } from "@/server/rate-limit";
import { isDeployedEnv, KNOWN_DEMO_PASSWORD } from "@/config/runtime";
import { log } from "@/server/log";
import { mfaRequired } from "@/server/auth/mfa-state";

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email("Érvénytelen e-mail cím."), password: z.string().min(1, "Adja meg a jelszót.").max(256, "Hibás e-mail cím vagy jelszó."), next: z.string().optional() });


function safeNext(next: string | undefined, fallback: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

export async function loginAction(_: unknown, form: FormData): Promise<ActionResult> {
  let target = "/";
  try {
    const { email, password, next } = loginSchema.parse(Object.fromEntries(form));
    // Brute force elleni fékezés (Postgres-alapú, több példányon is közös): csak a SIKERTELEN
    // próbálkozások számítanak, IP-címenként és fiókonként külön.
    const ip = await clientIp();
    const [byIp, byEmail] = await Promise.all([peek(RATE_RULES.loginFailIp, ip), peek(RATE_RULES.loginFailEmail, email)]);
    if (!byIp.ok || !byEmail.ok) return { ok: false, error: "Túl sok sikertelen próbálkozás. Próbálja újra néhány perc múlva." };
    // A nyilvánosan ismert demójelszó telepített (staging/production) környezetben soha nem fogadható el.
    const knownDemo = isDeployedEnv() && password === KNOWN_DEMO_PASSWORD;
    const user = knownDemo ? null : await db.user.findUnique({ where: { email } });
    const ok = user && user.isActive && (await verifyPassword(password, user.passwordHash));
    if (!ok || !user) {
      await Promise.all([hit(RATE_RULES.loginFailIp, ip), hit(RATE_RULES.loginFailEmail, email)]);
      if (knownDemo) log.warn("login rejected: known public demo password used in deployed environment");
      return { ok: false, error: "Hibás e-mail cím vagy jelszó." };
    }
    await reset(RATE_RULES.loginFailEmail, email);
    await createSession(user.id, (await headers()).get("user-agent"));
    const cartToken = (await cookies()).get(CART_COOKIE)?.value;
    if (cartToken) await db.cart.updateMany({ where: { token: cartToken, userId: null }, data: { userId: user.id } });
    target = safeNext(next, user.kind === "STAFF" ? "/admin" : user.kind === "PARTNER" ? "/partner" : "/fiokom");
    // munkatárs: a jelszó csak az első lépés – a második faktor (vagy annak beállítása) következik
    if (mfaRequired(user)) target = `${user.mfaEnabledAt ? "/belepes/ketlepcsos" : "/belepes/ketlepcsos/beallitas"}?next=${encodeURIComponent(target)}`;
  } catch (e) {
    return toErrorResult(e);
  }
  redirect(target);
}

const registerSchema = z.object({
  name: z.string().trim().min(2, "Adja meg a nevét.").max(120),
  email: z.string().trim().toLowerCase().email("Érvénytelen e-mail cím."),
  password: z.string().superRefine((v, ctx) => passwordIssues(v).forEach((m) => ctx.addIssue({ code: "custom", message: m }))),
  privacy: z.literal("on", { errorMap: () => ({ message: "Az adatkezelési tájékoztató elfogadása szükséges." }) }),
  marketing: z.string().optional(),
});

export async function registerAction(_: unknown, form: FormData): Promise<ActionResult> {
  try {
    await enforce(RATE_RULES.register);
    const d = registerSchema.parse(Object.fromEntries(form));
    if (await db.user.findUnique({ where: { email: d.email } })) return { ok: false, error: "Ezzel az e-mail címmel már van fiók." };
    const user = await db.user.create({ data: { name: d.name, email: d.email, passwordHash: await hashPassword(d.password), kind: "CUSTOMER", marketingOptIn: d.marketing === "on" } });
    await createSession(user.id, (await headers()).get("user-agent"));
  } catch (e) {
    return toErrorResult(e);
  }
  redirect("/fiokom");
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}
