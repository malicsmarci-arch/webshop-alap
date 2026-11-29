import { pick } from "./helpers";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/szolgaltatasok", "/szolgaltatasok/rendszeres-kertfenntartas", "/szolgaltatasi-terulet", "/rolam", "/ajanlatkeres", "/adatkezeles", "/impresszum"];

test("nincs vízszintes túlcsordulás, a koppintható elemek elég nagyok", async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path}: vízszintes görgetés`).toBeLessThanOrEqual(0);
    const small = await page.locator(".btn:visible").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent));
    expect(small, `${path}: túl kicsi gomb`).toEqual([]);
  }
});

test("mobilmenü és alsó CTA-sáv", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 1024, "csak mobil és tablet nézetben");
  await page.goto("/");
  const bar = page.locator('[data-track-place="mobil-sav"]');
  await expect(bar).toHaveAttribute("aria-hidden", "true"); // az első képernyőn nem tolakodik
  await page.mouse.wheel(0, 1400);
  await expect(bar).toHaveAttribute("aria-hidden", "false");
  await expect(bar.getByRole("link", { name: "Hívás" })).toHaveAttribute("href", "tel:+36301234567");

  await page.evaluate(() => window.scrollTo(0, 0));
  const toggle = page.getByRole("button", { name: "Menü megnyitása" });
  await toggle.click();
  const menu = page.getByRole("navigation", { name: "Mobil navigáció" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await toggle.click();
  await menu.getByRole("link", { name: "Hol dolgozom" }).click();
  await expect(page).toHaveURL("/szolgaltatasi-terulet");
  await expect(menu).toBeHidden();

  // az ajánlatkérő oldalon nincs alsó sáv (ott már a cél előtt áll a látogató)
  await page.goto("/ajanlatkeres");
  await expect(bar).toHaveCount(0);
  await expect(page.getByLabel("Telefonszám")).toHaveCount(0);
});

test("az űrlap mezői mobilbarát billentyűzetet és automatikus kitöltést kérnek", async ({ page }) => {
  await page.goto("/ajanlatkeres");
  await pick(page, "Fűnyírás, gyepápolás");
  await pick(page, "Egyszeri munka");
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await pick(page, "Keszthely");
  await expect(page.locator("#fotok")).toHaveAttribute("accept", "image/*");
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await expect(page.getByLabel("Telefonszám")).toHaveAttribute("type", "tel");
  await expect(page.getByLabel("Telefonszám")).toHaveAttribute("autocomplete", "tel");
  await expect(page.getByLabel(/E-mail-cím/)).toHaveAttribute("inputmode", "email");
  await expect(page.getByLabel("Név")).toHaveAttribute("autocomplete", "name");
  // 16 px-nél kisebb betűméretnél az iOS ránagyít a mezőre
  expect(await page.getByLabel("Név").evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
});

test("a választólapkák felirata keskeny képernyőn sem lóg ki és nem vágódik le", async ({ page }) => {
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/ajanlatkeres");
    const clipped = async () =>
      page.locator("label.choice").evaluateAll((labels) =>
        labels
          .filter((l) => {
            const face = l.querySelector<HTMLElement>(".choice-face")!;
            const text = face.lastElementChild as HTMLElement;
            const f = face.getBoundingClientRect();
            const t = text.getBoundingClientRect();
            // a szöveg a lapkán belül van, és a lapka a képernyőn belül
            return t.right > f.right + 0.5 || face.scrollWidth > face.clientWidth + 1 || f.right > window.innerWidth;
          })
          .map((l) => l.textContent?.trim()),
      );
    expect(await clipped(), `1. lépés, ${width}px`).toEqual([]);
    await pick(page, "Fűnyírás, gyepápolás");
    await pick(page, "Egyszeri munka");
    await page.getByRole("button", { name: "Tovább", exact: true }).click();
    expect(await clipped(), `2. lépés, ${width}px`).toEqual([]);
    await pick(page, "Vonyarcvashegy");
    await page.getByRole("button", { name: "Tovább", exact: true }).click();
    expect(await clipped(), `3. lépés, ${width}px`).toEqual([]);
    await page.evaluate(() => sessionStorage.clear());
  }
});

test("a nyitott mobilmenü párbeszédablak: a fókusz nem szökik a háttérbe, Esc után visszatér a gombra", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 1024, "csak mobil és tablet nézetben");
  await page.goto("/");
  const toggle = page.locator('button[aria-controls="mobil-menu"]');
  await toggle.click();
  const menu = page.getByRole("dialog", { name: "Menü" });
  await expect(menu).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await expect(page.locator("footer")).toHaveAttribute("inert", "");
  // két teljes kör Tabbal: a fókusz végig a fejlécen (és benne a menün) belül marad
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("header")), `${i + 1}. Tab`).toBe(true);
  }
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("header"))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect(page.locator("main")).not.toHaveAttribute("inert", "");
});
