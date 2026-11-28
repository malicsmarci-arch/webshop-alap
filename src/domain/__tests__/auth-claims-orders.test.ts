import { describe, expect, it } from "vitest";
import { isValidHuTaxNumber, partnerCan, staffCan } from "../auth/permissions";
import { findUnverifiedMarketingClaims } from "../catalog/claims";
import { canTransition, formatDocNumber } from "../orders/status";

describe("jogosultságok", () => {
  it("szerepkörök", () => {
    expect(staffCan("OWNER", "users:manage")).toBe(true);
    expect(staffCan("ADMIN", "users:manage")).toBe(false);
    expect(staffCan("WAREHOUSE", "inventory:write")).toBe(true);
    expect(staffCan("WAREHOUSE", "pricing:write")).toBe(false);
    expect(staffCan("CONTENT", "pricing:write")).toBe(false);
    expect(staffCan(null, "dashboard:read")).toBe(false);
  });
  it("partneri szerepek", () => {
    expect(partnerCan("VIEWER", "order")).toBe(false);
    expect(partnerCan("BUYER", "order")).toBe(true);
    expect(partnerCan("BUYER", "manage_members")).toBe(false);
    expect(partnerCan("ADMIN", "edit_company")).toBe(true);
  });
  it("magyar adószám ellenőrzés", () => {
    expect(isValidHuTaxNumber("12345676-2-20")).toBe(true);
    expect(isValidHuTaxNumber("12345678-2-20")).toBe(false);
    expect(isValidHuTaxNumber("1234567-2-20")).toBe(false);
    expect(isValidHuTaxNumber("12345676-9-20")).toBe(false);
  });
});

describe("marketingállítások (kozmetikum)", () => {
  it("kockázatos, igazolást igénylő állítások kiszűrése", () => {
    expect(findUnverifiedMarketingClaims("Allergiamentes, klinikailag igazolt párna")).toHaveLength(2);
    expect(findUnverifiedMarketingClaims("Gyógyítja a hátfájást, 100% biztonságos")).toHaveLength(2);
    expect(findUnverifiedMarketingClaims("Vegán formula")).toHaveLength(1);
  });
  it("semleges termékleírás átmegy", () => {
    expect(findUnverifiedMarketingClaims("Mázas kerámia bögre, 3 dl, nyolc színben.")).toEqual([]);
  });
});

describe("rendelési állapotgép", () => {
  it("átmenetek", () => {
    expect(canTransition("PENDING_PAYMENT", "PAID")).toBe(true);
    expect(canTransition("PAID", "PENDING_PAYMENT")).toBe(false);
    expect(canTransition("CANCELLED", "PAID")).toBe(false);
    expect(canTransition("AWAITING_SHIPPING_QUOTE", "PENDING_PAYMENT")).toBe(true);
  });
  it("bizonylatszám", () => {
    expect(formatDocNumber("WEB", 2026, 12)).toBe("WEB-2026-00012");
  });
});
