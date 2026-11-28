import { expect, test } from "@playwright/test";
import { BRAND, DIVISIONS, DIVISION_ORDER, divisionName } from "../../src/config/brand";
import { login, noConsentBanner } from "./helpers";

test.beforeEach(async ({ page }) => noConsentBanner(page));

test("márka a kezdőlapon: logó, üzletágak a navigációban, WebSite strukturált adat", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(new RegExp(BRAND.name));
  await expect(page.getByRole("link", { name: `${BRAND.name} – kezdőlap` })).toBeVisible();
  for (const k of DIVISION_ORDER) await expect(page.locator(`header a[href="${DIVISIONS[k].href}"]`).first()).toBeAttached();
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(ld).toContain('"WebSite"');
});

test("üzletági oldalcímek (SEO): leíró név + almárka", async ({ page }) => {
  for (const [path, key] of [["/termekek", "shop"], ["/partnereknek", "pro"]] as const) {
    await page.goto(path);
    await expect(page).toHaveTitle(new RegExp(divisionName(key)));
  }
});

test("ikon, manifest és megosztási kép elérhető", async ({ request }) => {
  expect((await request.get("/icon.svg")).status()).toBe(200);
  expect((await request.get("/opengraph-image")).headers()["content-type"]).toContain("image/png");
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.short_name).toBe(BRAND.name);
});

test("e-mail sablon márkázott: a demó postafiókban a feladó márka szerepel", async ({ page }) => {
  // rendelést generálunk, majd az adminban megnézzük a rögzített levelet
  await page.goto("/termek/golyostoll-10db");
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByText("Kosárba téve")).toBeVisible();
  await page.goto("/penztar");
  await page.fill("#email", "brand-e2e@demo.webshop.test");
  await page.fill("#phone", "+36301234567");
  await page.fill("#name", "Márka Teszt");
  await page.fill("#postalCode", "8360");
  await page.fill("#city", "Mintaváros");
  await page.fill("#street", "Teszt utca 2.");
  await page.getByRole("radio", { name: /Személyes átvétel/ }).check();
  await page.getByText("Elfogadom az").click();
  await page.getByTestId("place-order").click();
  await page.waitForURL(/\/fizetes\/teszt\//);
  await login(page, "tulajdonos@demo.webshop.test");
  await page.goto("/admin/postafiok");
  await expect(page.getByText(new RegExp(`\\[DEMÓ\\] ${BRAND.name} – Rendelés rögzítve`)).first()).toBeVisible();
});

test("admin és partnerportál a márka almárkáival", async ({ page }) => {
  await login(page, "partner@demo.webshop.test");
  await expect(page).toHaveTitle(new RegExp(divisionName("pro")));
  await expect(page.getByRole("img", { name: divisionName("pro") }).first()).toBeVisible();
});
