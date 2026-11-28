import { expect, test } from "@playwright/test";
import { login, noConsentBanner } from "./helpers";

test.beforeEach(async ({ page }) => noConsentBanner(page));

test("admin dashboard és szerepkör-alapú menü", async ({ page }) => {
  await login(page, "tulajdonos@demo.webshop.test");
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.getByRole("navigation", { name: "Admin navigáció" })).toContainText("Felhasználók és szerepek");
  await page.goto("/admin/rendelesek");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // a demórendelést kereséssel nézzük: élő stagingen a tesztek új rendelései lapozással hátrébb tolják
  await page.goto("/admin/rendelesek?q=WEB-2026-00001");
  await expect(page.getByText("WEB-2026-00001")).toBeVisible();
});

test("tartalomszerkesztő nem éri el a rendeléseket és a felhasználókezelést", async ({ page }) => {
  await login(page, "tartalom@demo.webshop.test");
  const nav = page.getByRole("navigation", { name: "Admin navigáció" });
  await expect(nav).toContainText("Tartalomkezelés");
  await expect(nav).not.toContainText("Rendelések");
  await page.goto("/admin/felhasznalok");
  await expect(page.getByText("Nincs jogosultsága ehhez a modulhoz")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("tulajdonos@demo.webshop.test");
});

test("partner: partneri árlista és más partner adatainak izolációja", async ({ page }) => {
  await login(page, "partner@demo.webshop.test");
  await expect(page).toHaveURL(/\/partner/);
  await page.goto("/partner/arlista");
  await expect(page.getByText("MB-MUG-001")).toBeVisible();
  // a másik partner (intézmény) rendelése nem nyitható meg
  const r = await page.goto("/partner/rendelesek/WEB-2026-00005");
  expect(r?.status()).toBe(404);
});

test("függő partner nem fér hozzá a portálhoz", async ({ page }) => {
  await login(page, "fuggo@demo.webshop.test");
  await page.goto("/partner");
  await expect(page.getByText(/jóváhagy/i).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Gyorsrendelés/ })).toHaveCount(0);
});

test("raktáros: készletet kezel, árat és felhasználót nem", async ({ page }) => {
  await login(page, "raktar@demo.webshop.test");
  const nav = page.getByRole("navigation", { name: "Admin navigáció" });
  await expect(nav).toContainText("Készlet és mozgások");
  await expect(nav).toContainText("Rendelések");
  await expect(nav).not.toContainText("Partneri árlisták");
  await page.goto("/admin/felhasznalok");
  await expect(page.getByText("Nincs jogosultsága ehhez a modulhoz")).toBeVisible();
});

test("vásárló: saját rendelés megnyitható, idegen nem", async ({ page }) => {
  await login(page, "vasarlo@demo.webshop.test");
  await page.goto("/fiokom/rendelesek/WEB-2026-00001");
  await expect(page.getByText("WEB-2026-00001").first()).toBeVisible();
  const r = await page.goto("/fiokom/rendelesek/WEB-2026-00002");
  expect(r?.status()).toBe(404);
});
