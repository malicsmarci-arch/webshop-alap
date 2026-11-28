import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "../db";
import { storageKey } from "@/config/brand";
import { mfaState } from "./mfa-state";

/**
 * Munkamenet-süti. Éles buildben `__Host-` előtag: a böngésző csak HTTPS-en, Domain attribútum
 * nélkül, Path=/ mellett fogadja el – így aldomain (pl. staging ↔ production) nem írhatja felül,
 * és a süti soha nem osztozik a két környezet között.
 */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? `__Host-${storageKey("session")}` : storageKey("session");
const SESSION_DAYS = 30;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export async function createSession(userId: string, userAgent?: string | null): Promise<void> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt, userAgent: userAgent?.slice(0, 250) } });
  await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof loadUser>>>;

async function loadUser(token: string) {
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: {
          partnerMembers: {
            include: { businessAccount: { select: { id: true, companyName: true, status: true, priceListId: true, paymentTermsDays: true } } },
          },
        },
      },
    },
  });
  if (!session || session.expiresAt < new Date() || !session.user.isActive) return null;
  // hitelesítési titkok soha nem kerülnek a munkamenet-felhasználóba (az kliens komponensig is eljuthat)
  const { passwordHash: _ph, mfaSecretEnc: _ms, mfaPendingSecretEnc: _mp, mfaLastStep: _ml, ...user } = session.user;
  return user;
}

/**
 * Az aktuális munkamenet azonosítója és második faktoros állapota (kérésenként egyszer).
 * A munkatársi admin-hozzáférés feltétele: `mfa.verified` (lásd requireStaff és az admin layout).
 */
export const getSessionContext = cache(async () => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) }, select: { id: true, expiresAt: true, mfaVerifiedAt: true, user: { select: { id: true, kind: true, isActive: true, mfaEnabledAt: true } } } });
  if (!session || session.expiresAt < new Date() || !session.user.isActive) return null;
  return { sessionId: session.id, userId: session.user.id, mfa: mfaState(session.user, session.mfaVerifiedAt) };
});

/** Az aktuális felhasználó (kérésenként egyszer betöltve). */
export const getCurrentUser = cache(async () => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return loadUser(token);
});
