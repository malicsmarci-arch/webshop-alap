import "server-only";
import { BRAND } from "@/config/brand";
import { audit } from "../audit";
import { db } from "../db";
import { UserError } from "../errors";
import { hit, peek, reset, RATE_RULES } from "../rate-limit";
import { decryptSecret, encryptSecret } from "./mfa-crypto";
import { generateRecoveryCodes, generateTotpSecret, hashRecoveryCode, normalizeRecoveryCode, otpauthUri, verifyTotp } from "./totp";

/**
 * Munkatársi kétlépcsős belépés (TOTP + egyszer használható helyreállító kódok).
 * - Telepített környezetben (staging, production) minden munkatársnak KÖTELEZŐ; fejlesztésben annak,
 *   aki bekapcsolta.
 * - A második faktor a MUNKAMENETHEZ kötött (`Session.mfaVerifiedAt`): jelszó után a munkamenet még nem
 *   ad admin-hozzáférést, a `requireStaff` és az admin felület csak igazolt munkamenetet enged.
 * - Visszajátszás ellen a felhasznált TOTP-lépés tárolódik; hibás kódokra fiókonkénti fékezés.
 */
export { mfaRequired, mfaState, type MfaState } from "./mfa-state";

/**
 * 1. lépés: a beállítandó titok (még nem aktív). Ha már van függő titok, azt adja vissza, így az oldal
 * frissítése nem cseréli le a telefonba már beolvasott kulcsot.
 */
export async function pendingEnrollment(userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, mfaEnabledAt: true, mfaPendingSecretEnc: true } });
  if (user.mfaEnabledAt) throw new UserError("A kétlépcsős belépés már be van kapcsolva.");
  let secret = user.mfaPendingSecretEnc ? decryptSecret(user.mfaPendingSecretEnc) : null;
  if (!secret) {
    secret = generateTotpSecret();
    await db.user.update({ where: { id: userId }, data: { mfaPendingSecretEnc: encryptSecret(secret) } });
  }
  return { secret, uri: otpauthUri(BRAND.name, user.email, secret) };
}

/**
 * 2. lépés: az alkalmazásban megjelenő kóddal megerősítve bekapcsol; a munkamenet igazolt lesz.
 * Visszaadja az egyszer megjelenő helyreállító kódokat (csak a hash-ük tárolódik).
 */
export async function confirmEnrollment(userId: string, sessionId: string, code: string): Promise<string[]> {
  await guardAttempts(userId);
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { mfaPendingSecretEnc: true, mfaEnabledAt: true } });
  if (user.mfaEnabledAt) throw new UserError("A kétlépcsős belépés már be van kapcsolva.");
  if (!user.mfaPendingSecretEnc) throw new UserError("Kezdje újra a beállítást.");
  const r = verifyTotp(decryptSecret(user.mfaPendingSecretEnc), code);
  if (!r.ok) return failAttempt(userId, "A kód nem megfelelő. Ellenőrizze a telefon óráját, és írja be a legfrissebb kódot.");
  const codes = generateRecoveryCodes();
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { mfaSecretEnc: user.mfaPendingSecretEnc, mfaPendingSecretEnc: null, mfaEnabledAt: new Date(), mfaLastStep: r.step } });
    await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
    await tx.mfaRecoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: hashRecoveryCode(c) })) });
    await tx.session.update({ where: { id: sessionId }, data: { mfaVerifiedAt: new Date() } });
    await audit({ actorId: userId, action: "auth.mfa_enabled", entityType: "User", entityId: userId }, tx);
  });
  await reset(RATE_RULES.mfaFailUser, userId);
  return codes;
}

/** Belépéskor: TOTP-kód vagy helyreállító kód → a munkamenet igazolt. */
export async function verifySecondFactor(userId: string, sessionId: string, input: string): Promise<{ usedRecoveryCode: boolean; remainingRecoveryCodes?: number }> {
  await guardAttempts(userId);
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { mfaSecretEnc: true, mfaEnabledAt: true, mfaLastStep: true } });
  if (!user.mfaEnabledAt || !user.mfaSecretEnc) throw new UserError("A kétlépcsős belépés nincs beállítva.");
  const digits = input.replace(/\s/g, "");
  if (/^\d{6}$/.test(digits)) {
    const r = verifyTotp(decryptSecret(user.mfaSecretEnc), digits, { lastStep: user.mfaLastStep });
    if (!r.ok) return failAttempt(userId, "A kód nem megfelelő vagy már felhasználták.");
    // feltételes frissítés: két egyidejű kérés közül csak az egyik használhatja ugyanazt a lépést
    const won = await db.user.updateMany({ where: { id: userId, OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: r.step } }] }, data: { mfaLastStep: r.step } });
    if (won.count === 0) return failAttempt(userId, "A kód nem megfelelő vagy már felhasználták.");
    await markVerified(userId, sessionId, "totp");
    return { usedRecoveryCode: false };
  }
  if (normalizeRecoveryCode(input).length !== 8) return failAttempt(userId, "A kód nem megfelelő.");
  const used = await db.mfaRecoveryCode.updateMany({ where: { userId, codeHash: hashRecoveryCode(input), usedAt: null }, data: { usedAt: new Date() } });
  if (used.count === 0) return failAttempt(userId, "A kód nem megfelelő vagy már felhasználták.");
  await markVerified(userId, sessionId, "recovery_code");
  const remaining = await db.mfaRecoveryCode.count({ where: { userId, usedAt: null } });
  return { usedRecoveryCode: true, remainingRecoveryCodes: remaining };
}

/** Új helyreállító kódok (a régiek érvénytelenek) – csak igazolt munkamenetből. */
export async function regenerateRecoveryCodes(userId: string): Promise<string[]> {
  const codes = generateRecoveryCodes();
  await db.$transaction(async (tx) => {
    await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
    await tx.mfaRecoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: hashRecoveryCode(c) })) });
    await audit({ actorId: userId, action: "auth.mfa_recovery_regenerated", entityType: "User", entityId: userId }, tx);
  });
  return codes;
}

/**
 * Elveszett eszköz: a tulajdonos visszaállítja egy másik munkatárs második faktorát. A munkatárs összes
 * munkamenete megszűnik, következő belépéskor újra be kell állítania.
 */
export async function resetMfaByAdmin(actorId: string, targetId: string) {
  if (actorId === targetId) throw new UserError("A saját kétlépcsős belépését nem állíthatja vissza így.");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: targetId }, data: { mfaSecretEnc: null, mfaPendingSecretEnc: null, mfaEnabledAt: null, mfaLastStep: null } });
    await tx.mfaRecoveryCode.deleteMany({ where: { userId: targetId } });
    await tx.session.deleteMany({ where: { userId: targetId } });
    await audit({ actorId, action: "auth.mfa_reset", entityType: "User", entityId: targetId }, tx);
  });
}

async function markVerified(userId: string, sessionId: string, method: string) {
  await db.session.update({ where: { id: sessionId }, data: { mfaVerifiedAt: new Date() } });
  await reset(RATE_RULES.mfaFailUser, userId);
  await audit({ actorId: userId, action: "auth.mfa_verified", entityType: "User", entityId: userId, after: { method } });
}

async function guardAttempts(userId: string) {
  if (!(await peek(RATE_RULES.mfaFailUser, userId)).ok) throw new UserError("Túl sok hibás kód. Próbálja újra néhány perc múlva.");
}

async function failAttempt(userId: string, message: string): Promise<never> {
  await hit(RATE_RULES.mfaFailUser, userId);
  throw new UserError(message);
}
