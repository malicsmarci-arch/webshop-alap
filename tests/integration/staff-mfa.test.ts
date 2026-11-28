import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => ({ token: null as string | null }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (/session$/.test(name) && jar.token ? { value: jar.token } : undefined), set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));

import { db } from "@/server/db";
import { hashToken, newToken, getCurrentUser } from "@/server/auth/session";
import { requireStaff, requireStaffSession } from "@/server/auth/guards";
import { confirmEnrollment, pendingEnrollment, regenerateRecoveryCodes, resetMfaByAdmin, verifySecondFactor } from "@/server/auth/mfa";
import { hashPassword } from "@/server/auth/password";
import { totp } from "@/server/auth/totp";
import { MfaRequiredError } from "@/domain/auth/permissions";

const prevEnv = process.env.APP_ENV;
afterEach(() => {
  if (prevEnv === undefined) delete process.env.APP_ENV;
  else process.env.APP_ENV = prevEnv;
  jar.token = null;
});

async function newStaff() {
  const email = `mfa-${Math.random().toString(36).slice(2, 10)}@teszt.webshop.test`;
  return db.user.create({ data: { email, name: "MFA teszt", kind: "STAFF", staffRole: "SALES", passwordHash: await hashPassword("Teszt-jelszo-2026") } });
}
async function newSession(userId: string) {
  const token = newToken();
  const s = await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + 3600_000) } });
  return { token, id: s.id };
}
async function enrolled() {
  const u = await newStaff();
  const s1 = await newSession(u.id);
  const { secret } = await pendingEnrollment(u.id);
  const codes = await confirmEnrollment(u.id, s1.id, totp(secret));
  return { u, s1, secret, codes };
}

describe("munkatársi 2FA – beállítás", () => {
  it("a függő titok az oldal frissítésekor sem változik; titkosítva tárolódik", async () => {
    const u = await newStaff();
    const a = await pendingEnrollment(u.id);
    const b = await pendingEnrollment(u.id);
    expect(b.secret).toBe(a.secret);
    expect(a.uri).toMatch(/^otpauth:\/\/totp\//);
    const row = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row.mfaPendingSecretEnc).toMatch(/^v1\./);
    expect(row.mfaPendingSecretEnc).not.toContain(a.secret);
    expect(row.mfaEnabledAt).toBeNull();
  });

  it("hibás kód: nem kapcsol be; helyes kód: bekapcsol, a munkamenet igazolt, 10 egyszer használható kód", async () => {
    const u = await newStaff();
    const s = await newSession(u.id);
    const { secret } = await pendingEnrollment(u.id);
    await expect(confirmEnrollment(u.id, s.id, "000000")).rejects.toThrow(/nem megfelelő/);
    const codes = await confirmEnrollment(u.id, s.id, totp(secret));
    expect(codes).toHaveLength(10);
    const row = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row.mfaEnabledAt).not.toBeNull();
    expect(row.mfaPendingSecretEnc).toBeNull();
    expect(row.mfaSecretEnc).toMatch(/^v1\./);
    expect((await db.session.findUniqueOrThrow({ where: { id: s.id } })).mfaVerifiedAt).not.toBeNull();
    expect(await db.mfaRecoveryCode.count({ where: { userId: u.id } })).toBe(10);
    const stored = await db.mfaRecoveryCode.findMany({ where: { userId: u.id } });
    for (const c of codes) expect(stored.some((x) => x.codeHash.includes(c.replace("-", "")))).toBe(false); // csak hash
    expect(await db.auditLog.count({ where: { entityId: u.id, action: "auth.mfa_enabled" } })).toBe(1);
  });
});

describe("munkatársi 2FA – belépés", () => {
  it("új munkamenet: TOTP-kóddal igazolódik; ugyanaz a kód másodszor (más munkamenetben sem) használható", async () => {
    const { u, secret } = await enrolled();
    const next = totp(secret, Date.now() + 30_000); // a beállításkori lépés már felhasználva
    const s2 = await newSession(u.id);
    await verifySecondFactor(u.id, s2.id, next);
    expect((await db.session.findUniqueOrThrow({ where: { id: s2.id } })).mfaVerifiedAt).not.toBeNull();
    const s3 = await newSession(u.id);
    await expect(verifySecondFactor(u.id, s3.id, next)).rejects.toThrow(/már felhasználták|nem megfelelő/);
    expect((await db.session.findUniqueOrThrow({ where: { id: s3.id } })).mfaVerifiedAt).toBeNull();
  });

  it("két egyidejű kérés ugyanazzal a kóddal: pontosan egy sikerül", async () => {
    const { u, secret } = await enrolled();
    const code = totp(secret, Date.now() + 30_000);
    const [a, b] = [await newSession(u.id), await newSession(u.id)];
    const r = await Promise.allSettled([verifySecondFactor(u.id, a.id, code), verifySecondFactor(u.id, b.id, code)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });

  it("helyreállító kód: egyszer használható, formátumtól függetlenül; a maradék száma visszajön", async () => {
    const { u, codes } = await enrolled();
    const s = await newSession(u.id);
    const r = await verifySecondFactor(u.id, s.id, codes[0].toUpperCase().replace("-", " "));
    expect(r).toEqual({ usedRecoveryCode: true, remainingRecoveryCodes: 9 });
    const s2 = await newSession(u.id);
    await expect(verifySecondFactor(u.id, s2.id, codes[0])).rejects.toThrow(/már felhasználták/);
  });

  it("új helyreállító kódok: a régiek érvénytelenek", async () => {
    const { u, codes } = await enrolled();
    const fresh = await regenerateRecoveryCodes(u.id);
    const s = await newSession(u.id);
    await expect(verifySecondFactor(u.id, s.id, codes[1])).rejects.toThrow();
    await expect(verifySecondFactor(u.id, s.id, fresh[0])).resolves.toMatchObject({ usedRecoveryCode: true });
  });

  it("5 hibás kód után a helyes is tiltott (fékezés fiókonként)", async () => {
    const { u, secret } = await enrolled();
    const s = await newSession(u.id);
    for (let i = 0; i < 5; i++) await expect(verifySecondFactor(u.id, s.id, "000000")).rejects.toThrow();
    await expect(verifySecondFactor(u.id, s.id, totp(secret, Date.now() + 30_000))).rejects.toThrow(/Túl sok/);
  });
});

describe("munkatársi 2FA – admin-hozzáférés", () => {
  beforeEach(() => {
    process.env.APP_ENV = "staging"; // telepített környezet
    process.env.STAFF_MFA_REQUIRED = "true"; // kötelezővé tett 2FA (opció)
  });
  afterEach(() => {
    delete process.env.STAFF_MFA_REQUIRED;
  });

  it("jelszóval igazolt, de MFA nélküli munkamenet: requireStaff és requireStaffSession is elutasít; igazolás után enged", async () => {
    const { u, secret } = await enrolled();
    const s = await newSession(u.id);
    jar.token = s.token;
    await expect(requireStaff("orders:read")).rejects.toBeInstanceOf(MfaRequiredError);
    await expect(requireStaffSession()).rejects.toBeInstanceOf(MfaRequiredError);
    await verifySecondFactor(u.id, s.id, totp(secret, Date.now() + 30_000));
    jar.token = s.token;
    // a getSessionContext kérésenként gyorsítótáraz – a következő kérést egy új hívásláncban szimuláljuk
    vi.resetModules();
    const fresh = await import("@/server/auth/guards");
    await expect(fresh.requireStaff("orders:read")).resolves.toMatchObject({ id: u.id });
  });

  it("beállítás nélküli munkatárs stagingben nem fér hozzá", async () => {
    const u = await newStaff();
    const s = await newSession(u.id);
    jar.token = s.token;
    await expect(requireStaff("orders:read")).rejects.toBeInstanceOf(MfaRequiredError);
  });

  it("alapbeállítás (nem kötelező): beállítás nélküli munkatárs belép; aki bekapcsolta, annak kell a kód", async () => {
    delete process.env.STAFF_MFA_REQUIRED;
    const u = await newStaff();
    const s = await newSession(u.id);
    jar.token = s.token;
    vi.resetModules();
    const g1 = await import("@/server/auth/guards");
    await expect(g1.requireStaffSession()).resolves.toMatchObject({ id: u.id });
    const { u: withMfa } = await enrolled();
    const fresh = await newSession(withMfa.id); // új, még nem igazolt munkamenet
    jar.token = fresh.token;
    vi.resetModules();
    const g2 = await import("@/server/auth/guards");
    await expect(g2.requireStaffSession()).rejects.toThrow(/kétlépcsős|második|MFA|2FA/i);
  });

  it("a munkamenet-felhasználóban nincs titok", async () => {
    const { s1 } = await enrolled();
    jar.token = s1.token;
    const u = (await getCurrentUser()) as Record<string, unknown>;
    for (const k of ["passwordHash", "mfaSecretEnc", "mfaPendingSecretEnc", "mfaLastStep"]) expect(u, k).not.toHaveProperty(k);
  });
});

describe("munkatársi 2FA – visszaállítás elveszett eszköz esetén", () => {
  it("a tulajdonos visszaállítja: titok és kódok törölve, minden munkamenet megszűnik, auditálva; magát nem állíthatja vissza", async () => {
    const owner = await db.user.findUniqueOrThrow({ where: { email: "tulajdonos@demo.webshop.test" } });
    const { u } = await enrolled();
    await newSession(u.id);
    await resetMfaByAdmin(owner.id, u.id);
    const row = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect([row.mfaSecretEnc, row.mfaEnabledAt, row.mfaLastStep]).toEqual([null, null, null]);
    expect(await db.mfaRecoveryCode.count({ where: { userId: u.id } })).toBe(0);
    expect(await db.session.count({ where: { userId: u.id } })).toBe(0);
    expect(await db.auditLog.count({ where: { entityId: u.id, action: "auth.mfa_reset", actorId: owner.id } })).toBe(1);
    await expect(resetMfaByAdmin(owner.id, owner.id)).rejects.toThrow(/saját/);
  });
});

describe("demó munkatársak 2FA-előkészítése (csak staging demóadatbázis)", () => {
  it("seed --provision-demo-mfa: csak a demó munkatársak, a titok a DEMO_MFA_SEED-ből; idempotens; a már beállítottat nem írja felül", async () => {
    const { execFileSync } = await import("node:child_process");
    const { demoMfaSecret } = await import("@/server/auth/demo-mfa");
    const { decryptSecret } = await import("@/server/auth/mfa-crypto");
    const seed = "s".repeat(40);
    const manual = await db.user.findUniqueOrThrow({ where: { email: "ertekesites@demo.webshop.test" } });
    await db.user.update({ where: { id: manual.id }, data: { mfaEnabledAt: new Date("2026-01-01"), mfaSecretEnc: "kézi" } });
    const real = await newStaff(); // nem demó munkatárs
    const run = () => execFileSync("npx", ["tsx", "prisma/seed.ts", "--provision-demo-mfa"], { env: { ...process.env, DEMO_MFA_SEED: seed }, encoding: "utf8" });
    try {
      expect(run()).toMatch(/fiók beállítva/);
      const demoStaff = await db.user.findMany({ where: { kind: "STAFF", isDemo: true } });
      for (const u of demoStaff) {
        expect(u.mfaEnabledAt, u.email).not.toBeNull();
        if (u.id !== manual.id) expect(decryptSecret(u.mfaSecretEnc!)).toBe(demoMfaSecret(seed, u.email));
      }
      expect((await db.user.findUniqueOrThrow({ where: { id: manual.id } })).mfaSecretEnc).toBe("kézi");
      expect((await db.user.findUniqueOrThrow({ where: { id: real.id } })).mfaEnabledAt).toBeNull();
      expect(run()).toMatch(/: 0 fiók beállítva/);
    } finally {
      await db.user.updateMany({ where: { kind: "STAFF", isDemo: true }, data: { mfaEnabledAt: null, mfaSecretEnc: null, mfaLastStep: null } });
    }
  });

  it("seed --reset-demo-mfa (DEMO_MFA_MODE=off): csak a demó munkatársak 2FA-ját törli, a valódi fiókét nem; idempotens", async () => {
    const { execFileSync } = await import("node:child_process");
    const { u: real } = await enrolled(); // nem demó munkatárs, bekapcsolt 2FA-val
    const demo = await db.user.findUniqueOrThrow({ where: { email: "raktar@demo.webshop.test" } });
    await db.user.update({ where: { id: demo.id }, data: { mfaEnabledAt: new Date(), mfaSecretEnc: "x", mfaLastStep: 5 } });
    await db.mfaRecoveryCode.create({ data: { userId: demo.id, codeHash: `h-${Date.now()}` } });
    const run = () => execFileSync("npx", ["tsx", "prisma/seed.ts", "--reset-demo-mfa"], { env: process.env, encoding: "utf8" });
    expect(run()).toMatch(/kikapcsolva: [1-9]\d* fiók/);
    const after = await db.user.findUniqueOrThrow({ where: { id: demo.id } });
    expect([after.mfaEnabledAt, after.mfaSecretEnc, after.mfaLastStep]).toEqual([null, null, null]);
    expect(await db.mfaRecoveryCode.count({ where: { userId: demo.id } })).toBe(0);
    expect((await db.user.findUniqueOrThrow({ where: { id: real.id } })).mfaEnabledAt).not.toBeNull();
    expect(run()).toMatch(/kikapcsolva: 0 fiók/);
  });

  it("a demó titok rövid seeddel nem származtatható", async () => {
    const { demoMfaSecret } = await import("@/server/auth/demo-mfa");
    expect(() => demoMfaSecret("rovid", "a@b.hu")).toThrow(/túl rövid/);
    expect(demoMfaSecret("x".repeat(32), "A@B.hu")).toBe(demoMfaSecret("x".repeat(32), "a@b.hu"));
  });
});
