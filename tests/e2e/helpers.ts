import { base32Decode, hotp, totpStep } from "../../src/server/auth/totp";
import { demoMfaSecret } from "../../src/server/auth/demo-mfa";
import type { Page } from "@playwright/test";

export async function noConsentBanner(page: Page) {
  await page.addInitScript(() => localStorage.setItem("ws_consent", "necessary"));
}

/** Demófiók-jelszó: helyben a fejlesztői alapértelmezés; staging élő tesztnél E2E_DEMO_PASSWORD (környezeti változó, nincs a repóban). */
export const DEMO_PASSWORD = process.env.E2E_DEMO_PASSWORD || "Demo-jelszo-2026";

// Demó munkatársak második faktora élő stagingen: a kód a DEMO_MFA_SEED-ből származtatott titokból.
// Fiókonként követjük az utoljára használt TOTP-lépést: ugyanaz a kód kétszer nem fogadható el, és egy
// hibás próbálkozás is a fékezést terhelné – ezért szükség esetén megvárjuk a következő lépést.
const usedStep = new Map<string, number>();
async function secondFactor(page: Page, email: string) {
  const seed = process.env.E2E_DEMO_MFA_SEED;
  if (!seed) throw new Error(`A(z) ${email} fiókhoz kétlépcsős belépés kell: adja meg az E2E_DEMO_MFA_SEED-et.`);
  const secret = demoMfaSecret(seed, email);
  let step = Math.max(totpStep(), (usedStep.get(email) ?? -1) + 1);
  while (step > totpStep() + 1) await page.waitForTimeout(1000); // a ±1 lépéses ablakon belül maradunk
  step = Math.max(step, totpStep());
  usedStep.set(email, step);
  await page.fill("#code", hotp(base32Decode(secret), step));
  await page.getByRole("button", { name: "Belépés" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/belepes"));
}

export async function login(page: Page, email: string, password = DEMO_PASSWORD) {
  await page.goto("/belepes");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "Belépés" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/belepes") || u.pathname.startsWith("/belepes/ketlepcsos"));
  const path = new URL(page.url()).pathname;
  if (path.startsWith("/belepes/ketlepcsos/beallitas")) throw new Error(`A(z) ${email} demó munkatárs kétlépcsős belépése nincs beállítva (seed --provision-demo-mfa).`);
  if (path.startsWith("/belepes/ketlepcsos")) await secondFactor(page, email);
}
