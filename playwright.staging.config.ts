import { defineConfig, devices } from "@playwright/test";

/**
 * ÉLŐ staging-tesztek (Railway). Nem fut a `pnpm verify`-ban – kézzel, a telepítés után:
 *   STAGING_URL=https://… STAGING_BASIC_USER=… STAGING_BASIC_PASS=… E2E_DEMO_PASSWORD=… \
 *     pnpm exec playwright test -c playwright.staging.config.ts
 * A hozzáférési adatok kizárólag környezeti változóból jönnek (a repóban nincs titok).
 * A tesztek szintetikus demóadaton dolgoznak (TESZT rendelések a staging adatbázisban).
 */
const url = process.env.STAGING_URL;
if (!url) throw new Error("STAGING_URL hiányzik");
const user = process.env.STAGING_BASIC_USER ?? "";
const pass = process.env.STAGING_BASIC_PASS ?? "";
// TLS-t bontó kimenő proxy mögött (fejlesztői sandbox) a forgalom a proxyn megy, és a böngésző a proxy
// saját tanúsítványát látja – csak ekkor kapcsoljuk ki a tanúsítvány-ellenőrzést (a valódi Railway-
// tanúsítványt ilyenkor a proxy ellenőrzi). Proxy nélkül teljes TLS-ellenőrzés.
const proxyServer = process.env.HTTPS_PROXY || process.env.https_proxy;
export const stagingNetwork = proxyServer ? { proxy: { server: proxyServer }, ignoreHTTPSErrors: true } : {};

export default defineConfig({
  testDir: "tests",
  testMatch: ["e2e/**/*.spec.ts", "staging/**/*.spec.ts"],
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 1, // alvó (Serverless) szolgáltatás ébredésekor az első kérés lassú / 502 lehet
  reporter: [["list"], ["json", { outputFile: ".verify/staging-live.json" }]],
  use: { baseURL: url, trace: "off", locale: "hu-HU", httpCredentials: { username: user, password: pass }, ...stagingNetwork },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec/ },
  ],
});
