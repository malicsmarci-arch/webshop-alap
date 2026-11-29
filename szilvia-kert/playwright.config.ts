import { randomBytes, scryptSync } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

/**
 * E2E: ÉLES BUILD (next build + next start) a TESZT adatbázison (TEST_DATABASE_URL), külön build-könyvtárral.
 * Szándékosan nem a fejlesztői szerver: a jogosultság, a gyorsítótárazás, a sütik és a kérések kezelése
 * éles módban eltér – azt teszteljük, ami ténylegesen kikerül.
 * A telefonszám és az e-mail itt TESZTADAT, hogy a hívás- és e-mail-gombok is ellenőrizhetők legyenek.
 */
const PORT = 3100;
const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgresql://szilvia:szilvia_dev@localhost:5432/szilvia_kert_test";
export const E2E_ADMIN_PASSWORD = "e2e-admin-jelszo-2026";
// a tesztszerver a KIVONATOLT jelszóval fut (ADMIN_PASSWORD_HASH) – az ajánlott éles beállítást teszteljük
const salt = randomBytes(16).toString("hex");
const ADMIN_HASH = ["scrypt", salt, scryptSync(E2E_ADMIN_PASSWORD, salt, 64).toString("hex")].join("$");

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off", locale: "hu-HU" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /(mobile|quote)\.spec/ },
    { name: "tablet", use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 } }, testMatch: /mobile\.spec/ },
  ],
  webServer: {
    command: `pnpm exec next build && pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: TEST_DB,
      NEXT_DIST_DIR: ".next-e2e",
      SITE_URL: `http://localhost:${PORT}`,
      SESSION_SECRET: "e2e-session-secret-0123456789-0123456789",
      ADMIN_PASSWORD_HASH: ADMIN_HASH,
      QUOTE_RETENTION_MONTHS: "12",
      EMAIL_PROVIDER: "log",
      STORAGE_DRIVER: "local",
      UPLOAD_DIR: "./storage/e2e-uploads",
      NEXT_PUBLIC_SITE_PHONE: "+36301234567",
      NEXT_PUBLIC_SITE_EMAIL: "teszt@example.com",
    },
  },
});
