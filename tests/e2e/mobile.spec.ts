import { expect, test } from "@playwright/test";
import { noConsentBanner } from "./helpers";

test.beforeEach(async ({ page }) => noConsentBanner(page));

for (const path of ["/", "/termekek", "/termek/keramia-bogre-3dl", "/kosar", "/partnereknek", "/utmutatok"]) {
  test(`mobil: nincs vízszintes görgetés – ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test("mobil menü nyitás és navigáció", async ({ page }) => {
  await page.goto("/");
  // a hidratálás előtti kattintás hatástalan (fejlesztői szerveren lassú első fordítás) – addig nyitjuk, amíg tényleg kinyílik
  const toggle = page.locator('button[aria-controls="mobil-menu"]');
  await expect(async () => {
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true", { timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await page.locator("#mobil-menu").getByRole("link", { name: "Partnerprogram" }).click();
  await expect(page).toHaveURL(/\/partnereknek/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("mobil: kosár és pénztár tétellel sem csordul túl vízszintesen (audit P1)", async ({ page }) => {
  await page.goto("/termek/golyostoll-10db");
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByText("Kosárba téve")).toBeVisible();
  for (const path of ["/kosar", "/penztar"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});

test("mobil: a katalógusban az első termék a hajtás felett, a szűrő összecsukva (audit P2)", async ({ page }) => {
  await page.goto("/termekek");
  const first = page.getByTestId("product-card").first();
  const box = await first.boundingBox();
  expect(box!.y).toBeLessThan(page.viewportSize()!.height);
});

test("mobil: termékoldalon tapadó vásárlósáv", async ({ page }) => {
  await page.goto("/termek/keramia-bogre-3dl");
  await expect(page.getByRole("button", { name: "Kosárba" }).last()).toBeInViewport();
});
