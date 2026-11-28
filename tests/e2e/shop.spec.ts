import { expect, test } from "@playwright/test";
import { BRAND } from "../../src/config/brand";
import { noConsentBanner } from "./helpers";

test.beforeEach(async ({ page }) => noConsentBanner(page));

test("kezdőlap és terméklista szűrés (márka, keresés)", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(BRAND.tagline);
  await page.goto(`/termekek?marka=${encodeURIComponent("Minta Manufaktúra (fiktív)")}`);
  await expect(page.getByTestId("product-card")).toHaveCount(3); // kerámia bögre + konyharuha + szatyor (a vázlat nem látszik)
  await page.goto("/kereses?q=toll");
  await expect(page.getByTestId("product-card")).toHaveCount(1);
});

test("termékoldal: színválasztó, a változat váltása frissíti a készletet; strukturált adat", async ({ page }) => {
  await page.goto("/termek/keramia-bogre-3dl");
  await expect(page.getByRole("radio")).toHaveCount(8);
  await page.getByText("#007 Levendula").click();
  await expect(page.getByText(/Rendelésre, kb\. 7 nap/)).toBeVisible();
  await expect(page.locator('script[type="application/ld+json"]').first()).toBeAttached();
});

test("vendég vásárlás: kosár → pénztár → mock fizetés → fizetett rendelés", async ({ page }) => {
  await page.goto("/termek/golyostoll-10db");
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByText("Kosárba téve")).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("1");
  await page.goto("/kosar");
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await page.getByTestId("go-checkout").click();
  await page.fill("#email", "e2e@demo.webshop.test");
  await page.fill("#phone", "+36301234567");
  await page.fill("#name", "E2E Vásárló");
  await page.fill("#postalCode", "8360");
  await page.fill("#city", "Mintaváros");
  await page.fill("#street", "Teszt utca 1.");
  await page.getByRole("radio", { name: /Házhozszállítás futárral/ }).check();
  await page.getByText("Elfogadom az").click();
  // 1 990 + 537 ÁFA + 1 590 szállítás + 429 ÁFA (hu-HU: négyjegyű összegnél nincs ezres tagolás)
  await expect(page.getByTestId("checkout-total")).toContainText("4546 Ft");
  await page.getByTestId("place-order").click();
  await page.waitForURL(/\/fizetes\/teszt\//);
  await expect(page.getByText("Mock fizetési szolgáltató")).toBeVisible();
  await page.getByTestId("pay-success").click();
  await page.waitForURL(new RegExp(`/rendeles/${BRAND.documents.order}-`));
  await expect(page.getByText("Fizetve")).toBeVisible();
  await expect(page.getByText(new RegExp(`TESZT-${BRAND.documents.order}-`))).toBeVisible();
});

test("hiányzó adatok: a pénztár nem engedi leadni ÁSZF nélkül", async ({ page }) => {
  await page.goto("/termek/golyostoll-10db");
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByText("Kosárba téve")).toBeVisible();
  await page.goto("/penztar");
  await page.fill("#email", "rossz-email");
  await page.getByTestId("place-order").click({ trial: false }).catch(() => {});
  await expect(page.getByRole("alert").first()).toBeVisible();
});

test("szállítási módok irányítószám szerint: budapesti kiszállítás csak Budapesten, egyedi ajánlat", async ({ page }) => {
  await page.goto("/termek/golyostoll-10db");
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByText("Kosárba téve")).toBeVisible();
  await page.goto("/penztar");
  await page.fill("#postalCode", "6720");
  await expect(page.getByRole("radio", { name: /Saját kiszállítás \(Budapest\)/ })).toBeDisabled();
  await page.fill("#postalCode", "1052");
  await expect(page.getByRole("radio", { name: /Saját kiszállítás \(Budapest\)/ })).toBeEnabled();
  await page.getByRole("radio", { name: /Egyedi szállítási ajánlat/ }).check();
  await expect(page.getByText("Fizetni csak a végösszeg ismeretében kell")).toBeVisible();
});

test("katalógus: kiemelt sorrend, a termékoldalon nincs duplikált jellemző-sor", async ({ page }) => {
  await page.goto("/termekek");
  await expect(page.getByTestId("product-card").first()).toBeVisible();
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/termek/asztali-led-lampa");
  await page.waitForLoadState("networkidle");
  expect(errors.filter((e) => e.includes("same key"))).toEqual([]);
  // a műszaki táblában nincs duplikált sor
  const labels = await page.locator("dl dt").allInnerTexts();
  expect(new Set(labels).size).toBe(labels.length);
});

test("belépés: hibás jelszó után az e-mail-cím megmarad (audit P2)", async ({ page }) => {
  await page.goto("/belepes");
  await page.fill("#email", "vasarlo@demo.webshop.test");
  await page.fill("#password", "rossz-jelszo-123");
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page.getByRole("alert").first()).toContainText("Hibás");
  await expect(page.locator("#email")).toHaveValue("vasarlo@demo.webshop.test");
});

test("katalógus: tartományon kívüli oldalszám az utolsó létező oldalra visz, a szűrő megmarad", async ({ page }) => {
  await page.goto("/termekek?keszleten=1&oldal=99");
  await expect(page).toHaveURL(/\/termekek\?keszleten=1$/);
  await expect(page.getByText(/\d+ termék/)).toBeVisible();
  await expect(page.getByText("Nincs a szűrésnek megfelelő termék")).toHaveCount(0);
});
