import { describe, expect, it } from "vitest";
import { assertMockAllowed, isDemoEnv, productionConfigIssues, requireSecret } from "./runtime";

const strong = "x".repeat(40);
const prod = { NODE_ENV: "production", SESSION_SECRET: strong, PAYMENT_WEBHOOK_SECRET: "y".repeat(40), MFA_ENCRYPTION_KEY: "m".repeat(40), DATABASE_URL: "postgresql://…", APP_URL: "https://example.hu" };

describe("futtatási mód és éles konfiguráció", () => {
  it("fejlesztés és DEMO_MODE demó, a sima éles nem", () => {
    expect(isDemoEnv({ NODE_ENV: "development" })).toBe(true);
    expect(isDemoEnv({ NODE_ENV: "production", DEMO_MODE: "true" })).toBe(true);
    expect(isDemoEnv({ NODE_ENV: "production" })).toBe(false);
  });
  it("élesben a mock fizetés, mock számlázás és a dev-outbox tiltott", () => {
    const issues = productionConfigIssues({ ...prod });
    expect(issues.join(" ")).toMatch(/PAYMENT_PROVIDER/);
    expect(issues.join(" ")).toMatch(/INVOICING_PROVIDER/);
    expect(issues.join(" ")).toMatch(/EMAIL_PROVIDER/);
    expect(() => assertMockAllowed("fizetés", { NODE_ENV: "production" })).toThrow();
    expect(() => assertMockAllowed("fizetés", { NODE_ENV: "production", DEMO_MODE: "true" })).not.toThrow();
  });
  it("valódi szolgáltatókkal és erős titkokkal nincs hiba", () => {
    expect(productionConfigIssues({ ...prod, BARION_POS_KEY: "0b5fe3b7-7f43-4cf2-9b1a-6c0f1f0d2a11", BARION_PAYEE: "penztar@example.test", SZAMLAZZ_AGENT_KEY: "fake-agent-key-0123456789", PAYMENT_PROVIDER: "barion", INVOICING_PROVIDER: "szamlazzhu", EMAIL_PROVIDER: "ses", PRODUCTION_LAUNCH_APPROVED: "true" }, { liveProviders: { PAYMENT_PROVIDER: ["barion"], INVOICING_PROVIDER: ["szamlazzhu"], EMAIL_PROVIDER: ["ses"] } })).toEqual([]);
  });
  it("gyenge vagy példa-titok, http APP_URL hibát ad", () => {
    const issues = productionConfigIssues({ ...prod, SESSION_SECRET: "change-me-dev-only-secret-min-32-chars-long", APP_URL: "http://x", PAYMENT_PROVIDER: "barion", INVOICING_PROVIDER: "b", EMAIL_PROVIDER: "e" });
    expect(issues.some((i) => i.includes("SESSION_SECRET"))).toBe(true);
    expect(issues.some((i) => i.includes("APP_URL"))).toBe(true);
  });
  it("titok: élesben kötelező, fejlesztésben nem a régi „dev” fallback", () => {
    expect(() => requireSecret("SESSION_SECRET", { NODE_ENV: "production" })).toThrow();
    expect(requireSecret("SESSION_SECRET", { NODE_ENV: "development" })).not.toBe("dev");
  });
});
