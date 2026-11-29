import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Env } from "./env";

/**
 * Egyszemélyes admin-belépés az ajánlatkérések postafiókjához.
 * Jelszó: ADMIN_PASSWORD (titokkezelőben). Munkamenet: HMAC-kel aláírt, lejáró süti – adatbázis nélkül.
 * ADMIN_PASSWORD nélkül az admin le van tiltva.
 */
const TTL_SEC = 60 * 60 * 12;
const cookieName = () => (process.env.NODE_ENV === "production" ? "__Host-kert-admin" : "kert-admin");

export function adminEnabled(env: Env = process.env): boolean {
  return (env.ADMIN_PASSWORD ?? "").length >= 12 && (env.SESSION_SECRET ?? "").length >= 32;
}

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

export function createToken(now = Date.now(), secret = process.env.SESSION_SECRET ?? ""): string {
  const exp = String(Math.floor(now / 1000) + TTL_SEC);
  return `${exp}.${sign(exp, secret)}`;
}

export function verifyToken(token: string | undefined, now = Date.now(), secret = process.env.SESSION_SECRET ?? ""): boolean {
  if (!token || secret.length < 32) return false;
  const [exp, mac] = token.split(".");
  if (!exp || !mac || !/^\d+$/.test(exp)) return false;
  const expected = Buffer.from(sign(exp, secret));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given) && Number(exp) * 1000 > now;
}

export function passwordMatches(given: string, env: Env = process.env): boolean {
  const expected = env.ADMIN_PASSWORD ?? "";
  if (expected.length < 12) return false;
  // azonos hosszúságú kivonatok összehasonlítása: a hossz sem szivárog ki
  const a = createHmac("sha256", "cmp").update(given).digest();
  const b = createHmac("sha256", "cmp").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function isAdmin(): Promise<boolean> {
  if (!adminEnabled()) return false;
  return verifyToken((await cookies()).get(cookieName())?.value);
}

export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/belepes");
}

export async function startAdminSession(): Promise<void> {
  (await cookies()).set(cookieName(), createToken(), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: TTL_SEC });
}

export async function endAdminSession(): Promise<void> {
  (await cookies()).delete(cookieName());
}
