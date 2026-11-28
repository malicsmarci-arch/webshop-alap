import { expect, test, type Page } from "@playwright/test";
import { DEMO_PASSWORD, noConsentBanner } from "./helpers";
import { base32Decode, hotp, totpStep } from "../../src/server/auth/totp";

// Helyben (fejlesztői mód) a 2FA csak annak kötelező, aki bekapcsolta – így ez a teszt a teljes folyamatot
// egy demó munkatárssal végigjárja, a végén a tulajdonos visszaállítja. Élő stagingen a demó fiókok
// előre be vannak állítva, ott ez a forgatókönyv nem futtatható.
test.skip(!!process.env.STAGING_URL, "csak helyi adatbázison (élő stagingen a demó munkatársak 2FA-ja előre beállított)");
test.beforeEach(async ({ page }) => noConsentBanner(page));

const EMAIL = "tartalom@demo.webshop.test";
let usedStep = -1;
const nextCode = (secret: string) => {
  const step = Math.max(totpStep(), usedStep + 1);
  usedStep = step;
  return hotp(base32Decode(secret), step);
};

async function passwordStep(page: Page, email: string) {
  await page.goto("/belepes");
  await page.fill("#email", email);
  await page.fill("#password", DEMO_PASSWORD);
  await page.getByRole("button", { name: "Belépés" }).click();
}
async function logout(page: Page) {
  await page.getByRole("button", { name: "Kilépés" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/admin"));
}

test("munkatársi 2FA: beállítás, belépés kóddal és helyreállító kóddal, igazolatlan munkamenet nem lát admint, visszaállítás", async ({ page }) => {
  test.setTimeout(120_000);
  page.on("dialog", (d) => d.accept());

  // 1) bekapcsolás a saját biztonsági oldalról
  await passwordStep(page, EMAIL);
  await page.waitForURL(/\/admin/);
  await page.goto("/admin/biztonsag");
  await page.getByRole("link", { name: "Beállítás most" }).click();
  await expect(page).toHaveURL(/\/belepes\/ketlepcsos\/beallitas/);
  await expect(page.getByRole("img", { name: /QR-kód/ }).locator("svg")).toBeVisible();
  const secret = (await page.getByTestId("mfa-secret").innerText()).replace(/\s/g, "");
  expect(secret).toMatch(/^[A-Z2-7]{32}$/);
  await page.fill("#code", "000000");
  await page.getByRole("button", { name: "Bekapcsolás" }).click();
  await expect(page.getByText("A kód nem megfelelő")).toBeVisible();
  await page.fill("#code", nextCode(secret));
  await page.getByRole("button", { name: "Bekapcsolás" }).click();
  await expect(page.getByTestId("recovery-codes").locator("li")).toHaveCount(10);
  const codes = (await page.getByTestId("recovery-codes").locator("li").allInnerTexts()).map((s) => s.trim());
  expect(codes).toHaveLength(10);
  await page.getByTestId("mfa-continue").click();
  await expect(page).toHaveURL(/\/admin\/biztonsag/);
  await expect(page.getByTestId("mfa-remaining")).toHaveText("10");
  await logout(page);

  // 2) jelszó után az admin nem érhető el, amíg a kód nincs megadva
  await passwordStep(page, EMAIL);
  await expect(page).toHaveURL(/\/belepes\/ketlepcsos(\?|$)/);
  await page.goto("/admin/termekek");
  await expect(page).toHaveURL(/\/belepes\/ketlepcsos\?next=%2Fadmin%2Ftermekek/);
  await page.fill("#code", nextCode(secret));
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page).toHaveURL(/\/admin\/termekek/);
  await logout(page);

  // 3) helyreállító kód (telefon nélkül) – egyszer használható
  await passwordStep(page, EMAIL);
  await page.getByRole("button", { name: /helyreállító kódot használok/ }).click();
  await page.fill("#code", codes[0]);
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page).toHaveURL(/\/admin/);
  await page.goto("/admin/biztonsag");
  await expect(page.getByTestId("mfa-remaining")).toHaveText("9");
  await logout(page);

  // 4) elveszett eszköz: a tulajdonos visszaállítja
  await passwordStep(page, "tulajdonos@demo.webshop.test");
  await page.waitForURL(/\/admin/);
  await page.goto("/admin/felhasznalok");
  const row = page.getByRole("row").filter({ hasText: EMAIL });
  await expect(row).toContainText("2FA: bekapcsolva");
  await row.getByRole("button", { name: "2FA visszaállítása" }).click();
  await expect(page.getByRole("row").filter({ hasText: EMAIL })).toContainText("2FA: nincs beállítva");
});
