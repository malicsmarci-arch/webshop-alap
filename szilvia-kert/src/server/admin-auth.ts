import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import type { Env } from "./env";

/**
 * Egyszemélyes admin-belépés az ajánlatkérések postafiókjához.
 * Jelszó: ADMIN_PASSWORD_HASH (ajánlott) vagy ADMIN_PASSWORD (titokkezelőben). Munkamenet: HMAC-kel aláírt, lejáró süti + adatbázis-sor (visszavonható).
 * ADMIN_PASSWORD nélkül az admin le van tiltva.
 */
const TTL_SEC = 60 * 60 * 12;
const cookieName = () => (process.env.NODE_ENV === "production" ? "__Host-kert-admin" : "kert-admin");

const HASH_RE = /^scrypt\$([a-f0-9]{32})\$([a-f0-9]{128})$/;

/** Jelszókivonat előállítása (pnpm admin:hash). Formátum: scrypt$<só>$<kivonat>. */
export function hashPassword(password: string, salt = randomBytes(16).toString("hex")): string {
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

export function adminEnabled(env: Env = process.env): boolean {
  const hasPassword = HASH_RE.test(env.ADMIN_PASSWORD_HASH ?? "") || (env.ADMIN_PASSWORD ?? "").length >= 12;
  return hasPassword && (env.SESSION_SECRET ?? "").length >= 32;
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

/**
 * Jelszó-ellenőrzés. Elsőbbséget élvez az ADMIN_PASSWORD_HASH (scrypt-kivonat: a környezeti változókhoz
 * hozzáférő sem látja a jelszót); ennek hiányában a nyílt ADMIN_PASSWORD érvényes (egyszerűbb, de gyengébb).
 */
export function passwordMatches(given: string, env: Env = process.env): boolean {
  const m = HASH_RE.exec(env.ADMIN_PASSWORD_HASH ?? "");
  if (m) return timingSafeEqual(scryptSync(given, m[1], 64), Buffer.from(m[2], "hex"));
  if (env.ADMIN_PASSWORD_HASH) return false; // hibás formátumú kivonat mellett nem esünk vissza a nyílt jelszóra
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
