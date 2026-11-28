import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * A TOTP-titkok tárolás közbeni titkosítása (AES-256-GCM). Kulcs: MFA_ENCRYPTION_KEY (telepített
 * környezetben kötelező, min. 32 karakter, a többi titoktól eltérő). Fejlesztésben/tesztben, ha nincs
 * megadva, a SESSION_SECRET-ből származtatott kulcs (csak helyi használatra).
 * Formátum: `v1.<iv>.<tag>.<ciphertext>` (base64url). A rendelés/fiók adatbázis-mentése így önmagában
 * nem ad hozzáférést a második faktorhoz.
 */
function key(env: NodeJS.ProcessEnv = process.env): Buffer {
  const raw = env.MFA_ENCRYPTION_KEY || (env.SESSION_SECRET ? `dev-derived:${env.SESSION_SECRET}` : "");
  if (!raw) throw new Error("MFA_ENCRYPTION_KEY hiányzik.");
  return createHash("sha256").update(`webshop-mfa-v1:${raw}`).digest();
}

export function encryptSecret(plain: string, env: NodeJS.ProcessEnv = process.env): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(env), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptSecret(enc: string, env: NodeJS.ProcessEnv = process.env): string {
  const [v, iv, tag, ct] = enc.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Ismeretlen MFA-titok formátum.");
  const d = createDecipheriv("aes-256-gcm", key(env), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
}
