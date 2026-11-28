import { describe, expect, it } from "vitest";
import { couponDraftSchema, couponState } from "../marketing/coupon";
import { canReturnTransition, returnTransitions, validateReturnItems } from "../returns/status";
import { canPartnerTransition } from "../partners/status";
import { checkModeChange, LIVE_LOCKED_MESSAGE } from "../integrations/modes";
import { staffChangeError } from "../auth/staff-rules";
import { jsonDiff } from "../audit/diff";

describe("kupon-űrlap validálás", () => {
  it("normalizálja a kódot és az üres mezőket", () => {
    const c = couponDraftSchema.parse({ code: " tavasz-10 ", type: "PERCENT", value: "10", minOrderNet: "", maxUses: "50", validFrom: "", validUntil: "2026-12-31", b2cOnly: "on", isActive: "on", campaign: "" });
    expect(c.code).toBe("TAVASZ-10");
    expect(c.minOrderNet).toBeNull();
    expect(c.maxUses).toBe(50);
    expect(c.b2cOnly).toBe(true);
    expect(c.validUntil).toBeInstanceOf(Date);
    expect(c.campaign).toBeNull();
  });
  it("elutasítja a hibás értékeket", () => {
    expect(couponDraftSchema.safeParse({ code: "ÁRVÍZ", type: "PERCENT", value: 10 }).success).toBe(false);
    expect(couponDraftSchema.safeParse({ code: "SOK", type: "PERCENT", value: 150 }).success).toBe(false);
    expect(couponDraftSchema.safeParse({ code: "FIX", type: "FIXED", value: 0 }).success).toBe(false);
    expect(couponDraftSchema.safeParse({ code: "DATUM", type: "FIXED", value: 100, validFrom: "2026-05-02", validUntil: "2026-05-01" }).success).toBe(false);
  });
  it("ingyenes szállításnál az érték 0", () => {
    expect(couponDraftSchema.parse({ code: "SZALLIT", type: "FREE_SHIPPING", value: 999 }).value).toBe(0);
  });
  it("állapot", () => {
    const now = new Date("2026-06-01");
    expect(couponState({ isActive: true, usedCount: 0 }, now).key).toBe("active");
    expect(couponState({ isActive: true, usedCount: 5, maxUses: 5 }, now).key).toBe("exhausted");
    expect(couponState({ isActive: true, usedCount: 0, validUntil: new Date("2026-05-01") }, now).key).toBe("expired");
    expect(couponState({ isActive: false, usedCount: 0 }, now).key).toBe("inactive");
  });
});

describe("visszáru állapotgép", () => {
  it("engedélyezett és tiltott átmenetek", () => {
    expect(canReturnTransition("RETURN", "REQUESTED", "APPROVED")).toBe(true);
    expect(canReturnTransition("RETURN", "REQUESTED", "REFUNDED")).toBe(false);
    expect(canReturnTransition("RETURN", "APPROVED", "RESOLVED")).toBe(false);
    expect(canReturnTransition("COMPLAINT", "APPROVED", "RESOLVED")).toBe(true);
    expect(returnTransitions("RETURN", "RESOLVED")).toEqual([]);
  });
  it("tételek ellenőrzése", () => {
    const oi = [{ id: "a", quantity: 3 }];
    expect(validateReturnItems([{ orderItemId: "a", quantity: 2 }], oi)).toEqual([]);
    expect(validateReturnItems([{ orderItemId: "a", quantity: 4 }], oi)).toHaveLength(1);
    expect(validateReturnItems([], oi)).toHaveLength(1);
  });
});

describe("partner állapotgép", () => {
  it("függőből jóváhagyható, jóváhagyottból csak felfüggeszthető", () => {
    expect(canPartnerTransition("PENDING", "APPROVED")).toBe(true);
    expect(canPartnerTransition("APPROVED", "REJECTED")).toBe(false);
    expect(canPartnerTransition("APPROVED", "SUSPENDED")).toBe(true);
    expect(canPartnerTransition("SUSPENDED", "APPROVED")).toBe(true);
  });
});

describe("integrációs módok", () => {
  it("LIVE mindig zárolva", () => {
    expect(checkModeChange({ to: "LIVE", origin: "local", envConfigured: true })).toEqual({ ok: false, reason: LIVE_LOCKED_MESSAGE });
    expect(checkModeChange({ to: "LIVE", origin: "external", envVar: "X", envConfigured: true }).ok).toBe(false);
  });
  it("sandbox csak beállított kulccsal, mock csak helyi szolgáltatónál", () => {
    expect(checkModeChange({ to: "SANDBOX", origin: "external", envVar: "BARION_POS_KEY", envConfigured: false }).ok).toBe(false);
    expect(checkModeChange({ to: "SANDBOX", origin: "external", envVar: "BARION_POS_KEY", envConfigured: true }).ok).toBe(true);
    expect(checkModeChange({ to: "MOCK", origin: "external", envConfigured: false }).ok).toBe(false);
    expect(checkModeChange({ to: "MOCK", origin: "mock", envConfigured: false }).ok).toBe(true);
    expect(checkModeChange({ to: "DISABLED", origin: "external", envConfigured: false }).ok).toBe(true);
  });
});

describe("munkatárs-kezelési szabályok", () => {
  const base = { actorId: "a", targetId: "b", targetRole: "OWNER" as const, targetActive: true };
  it("utolsó OWNER védelme", () => {
    expect(staffChangeError({ ...base, deactivate: true, activeOwnerCount: 1 })).toMatch(/utolsó/);
    expect(staffChangeError({ ...base, newRole: "ADMIN", activeOwnerCount: 1 })).toMatch(/utolsó/);
    expect(staffChangeError({ ...base, deactivate: true, activeOwnerCount: 2 })).toBeNull();
  });
  it("önmaga nem inaktiválható", () => {
    expect(staffChangeError({ ...base, targetId: "a", deactivate: true, activeOwnerCount: 3 })).toMatch(/Saját/);
  });
});

describe("audit diff", () => {
  it("változás, hozzáadás, törlés", () => {
    const rows = jsonDiff({ status: "PENDING", a: { x: 1 }, gone: true }, { status: "APPROVED", a: { x: 1, y: 2 } });
    expect(rows).toEqual([
      { path: "a.y", kind: "added", after: 2 },
      { path: "gone", kind: "removed", before: true },
      { path: "status", kind: "changed", before: "PENDING", after: "APPROVED" },
    ]);
  });
});
