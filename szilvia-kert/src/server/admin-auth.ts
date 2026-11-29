import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import type { Env } from "./env";

/**
 * Egyszemélyes admin-belépés az ajánlatkérések postafiókjához.
 * Jelszó: ADMIN_PASSWORD (titokkezelőben). Munkamenet: HMAC-kel aláírt, lejáró süti + adatbázis-sor (visszavonható).
 * ADMIN_PASSWORD nélkül az admin le van tiltva.
 */
const TTL_SEC = 60 * 60 * 12;
const cookieName = () => (process.env.NODE_ENV === "production" ? "__Host-kert-admin" : "kert-admin");

export function adminEnabled(env: Env = process.env): boolean {
  return (env.ADMIN_PASSWORD ?? "").length >= 12 && (env.SESSION_SECRET ?? "").length >= 32;
}

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

/** Token: `<munkamenet-azonosító>.<lejárat>.<aláírás>`. Az aláírás a hamisítást, az adatbázis-sor a visszavonást kezeli. */
export function createToken(sessionId: string, now = Date.now(), secret = process.env.SESSION_SECRET ?? ""): string {
  const payload = `${sessionId}.${Math.floor(now / 1000) + TTL_SEC}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** Aláírás és lejárat ellenőrzése. Érvényes token esetén a munkamenet azonosítóját adja vissza. */
export function verifyToken(token: string | undefined, now = Date.now(), secret = process.env.SESSION_SECRET ?? ""): string | null {
  if (!token || secret.length < 32) return null;
  const [id, exp, mac] = token.split(".");
  if (!id || !exp || !mac || !/^[a-f0-9]{32}$/.test(id) || !/^\d+$/.test(exp)) return null;
  const expected = Buffer.from(sign(`${id}.${exp}`, secret));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return Number(exp) * 1000 > now ? id : null;
}

export function passwordMatches(given: string, env: Env = process.env): boolean {
  const expected = env.ADMIN_PASSWORD ?? "";
  if (expected.length < 12) return false;
  // azonos hosszúságú kivonatok összehasonlítása: a hossz sem szivárog ki
  const a = createHmac("sha256", "cmp").update(given).digest();
  const b = createHmac("sha256", "cmp").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Bejelentkezett-e az admin. Az aláírt sütin túl a munkamenetnek az adatbázisban is léteznie kell:
 * kilépés után a korábbi (akár ellopott) süti azonnal érvénytelen.
 */
export async function isAdmin(): Promise<boolean> {
  if (!adminEnabled()) return false;
  const id = verifyToken((await cookies()).get(cookieName())?.value);
  if (!id) return false;
  const session = await db.adminSession.findUnique({ where: { id } });
  return !!session && session.expiresAt > new Date();
}

export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/belepes");
}

export async function startAdminSession(): Promise<void> {
  const id = randomBytes(16).toString("hex");
  const now = new Date();
  await db.adminSession.deleteMany({ where: { expiresAt: { lt: now } } });
  await db.adminSession.create({ data: { id, expiresAt: new Date(now.getTime() + TTL_SEC * 1000) } });
  (await cookies()).set(cookieName(), createToken(id), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: TTL_SEC });
}

export async function endAdminSession(): Promise<void> {
  const jar = await cookies();
  const id = verifyToken(jar.get(cookieName())?.value);
  if (id) await db.adminSession.deleteMany({ where: { id } });
  jar.delete(cookieName());
}
