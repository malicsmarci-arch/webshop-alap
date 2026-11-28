import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, generateRecoveryCodes, generateTotpSecret, hashRecoveryCode, hotp, otpauthUri, totp, totpStep, verifyTotp } from "./totp";
import { decryptSecret, encryptSecret } from "./mfa-crypto";
import { mfaRequired, mfaState } from "./mfa-state";

describe("TOTP (RFC 6238)", () => {
  const key = Buffer.from("12345678901234567890");
  it("a szabvány tesztvektorai (SHA-1, 8 jegy)", () => {
    const vectors: Array<[number, string]> = [[59, "94287082"], [1111111109, "07081804"], [1111111111, "14050471"], [1234567890, "89005924"], [2000000000, "69279037"], [20000000000, "65353130"]];
    for (const [t, code] of vectors) expect(hotp(key, Math.floor(t / 30), 8)).toBe(code);
  });
  it("base32 oda-vissza; RFC 4648 minta", () => {
    expect(base32Encode(key)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode("gezd gnbv-gy3t qojq gezd gnbv gy3t qojq").equals(key)).toBe(true);
    expect(() => base32Decode("1!")).toThrow();
    const s = generateTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(s)).toHaveLength(20);
  });
  it("ellenőrzés: aktuális és ±1 lépés elfogadva, ±2 nem; visszajátszás (lastStep) elutasítva; formátum", () => {
    const s = generateTotpSecret();
    const now = 1_800_000_000_000;
    expect(verifyTotp(s, totp(s, now), { nowMs: now })).toEqual({ ok: true, step: totpStep(now) });
    expect(verifyTotp(s, totp(s, now - 30_000), { nowMs: now }).ok).toBe(true);
    expect(verifyTotp(s, totp(s, now + 30_000), { nowMs: now }).ok).toBe(true);
    expect(verifyTotp(s, totp(s, now - 60_000), { nowMs: now }).ok).toBe(false);
    expect(verifyTotp(s, totp(s, now), { nowMs: now, lastStep: totpStep(now) }).ok).toBe(false);
    expect(verifyTotp(s, "12345", { nowMs: now }).ok).toBe(false);
    expect(verifyTotp(s, "abcdef", { nowMs: now }).ok).toBe(false);
  });
  it("otpauth URI a hitelesítő alkalmazásokhoz", () => {
    expect(otpauthUri("Pelda Kft", "anna@example.com", "ABC")).toBe("otpauth://totp/Pelda%20Kft%3Aanna%40example.com?secret=ABC&issuer=Pelda%20Kft&algorithm=SHA1&digits=6&period=30");
  });
  it("helyreállító kódok: 10 egyedi, félreolvasható karakter nélkül; a hash formátumfüggetlen", () => {
    const codes = generateRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) expect(c).toMatch(/^[a-hj-km-np-z2-9]{4}-[a-hj-km-np-z2-9]{4}$/);
    expect(hashRecoveryCode("ABCD-2345")).toBe(hashRecoveryCode("abcd 2345"));
  });
});

describe("TOTP-titok titkosítása (AES-256-GCM)", () => {
  const env = { MFA_ENCRYPTION_KEY: "k".repeat(48) } as unknown as NodeJS.ProcessEnv;
  it("oda-vissza; minden titkosítás más (véletlen IV); a titok nem olvasható a tárolt értékből", () => {
    const a = encryptSecret("JBSWY3DPEHPK3PXP", env);
    expect(a).not.toBe(encryptSecret("JBSWY3DPEHPK3PXP", env));
    expect(a).not.toContain("JBSWY3DPEHPK3PXP");
    expect(decryptSecret(a, env)).toBe("JBSWY3DPEHPK3PXP");
  });
  it("más kulccsal vagy módosított adattal nem fejthető vissza", () => {
    const a = encryptSecret("JBSWY3DPEHPK3PXP", env);
    expect(() => decryptSecret(a, { MFA_ENCRYPTION_KEY: "x".repeat(48) } as unknown as NodeJS.ProcessEnv)).toThrow();
    const parts = a.split(".");
    parts[3] = Buffer.from("tamper").toString("base64url");
    expect(() => decryptSecret(parts.join("."), env)).toThrow();
  });
});

describe("mikor kötelező a második faktor", () => {
  const staff = { kind: "STAFF", mfaEnabledAt: null };
  it("alapból sehol sem kötelező (tulajdonosi döntés); aki bekapcsolta, annak igen", () => {
    for (const APP_ENV of ["development", "staging", "production"]) {
      const env = { APP_ENV } as unknown as NodeJS.ProcessEnv;
      expect(mfaRequired(staff, env), APP_ENV).toBe(false);
      expect(mfaRequired({ kind: "STAFF", mfaEnabledAt: new Date() }, env), APP_ENV).toBe(true);
    }
  });
  it("STAFF_MFA_REQUIRED=true: telepített környezetben minden munkatársnak; vásárlónak/partnernek nem; fejlesztésben hatástalan", () => {
    expect(mfaRequired(staff, { APP_ENV: "development", STAFF_MFA_REQUIRED: "true" } as unknown as NodeJS.ProcessEnv)).toBe(false);
    for (const APP_ENV of ["staging", "production"]) {
      const env = { APP_ENV, STAFF_MFA_REQUIRED: "true" } as unknown as NodeJS.ProcessEnv;
      expect(mfaRequired(staff, env)).toBe(true);
      expect(mfaRequired({ kind: "CUSTOMER", mfaEnabledAt: null }, env)).toBe(false);
      expect(mfaRequired({ kind: "PARTNER", mfaEnabledAt: null }, env)).toBe(false);
    }
  });
  it("fejlesztésben csak annak, aki bekapcsolta", () => {
    const env = { APP_ENV: "development" } as unknown as NodeJS.ProcessEnv;
    expect(mfaRequired(staff, env)).toBe(false);
    expect(mfaRequired({ kind: "STAFF", mfaEnabledAt: new Date() }, env)).toBe(true);
  });
  it("igazolt csak akkor, ha a munkamenetben megadta (kötelező esetben)", () => {
    const env = { APP_ENV: "staging", STAFF_MFA_REQUIRED: "true" } as unknown as NodeJS.ProcessEnv;
    expect(mfaState(staff, null, env)).toEqual({ required: true, enabled: false, verified: false });
    expect(mfaState({ kind: "STAFF", mfaEnabledAt: new Date() }, new Date(), env).verified).toBe(true);
    expect(mfaState({ kind: "CUSTOMER", mfaEnabledAt: null }, null, env).verified).toBe(true);
  });
});
