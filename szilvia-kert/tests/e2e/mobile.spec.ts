import { expect, test } from "@playwright/test";

const PAGES = ["/", "/szolgaltatasok", "/szolgaltatasok/funyiras", "/kertepites", "/szolgaltatasi-terulet", "/rolunk", "/kapcsolat", "/adatkezeles", "/impresszum"];

test("nincs vízszintes túlcsordulás, a gombok elég nagyok, a fejléc és benne a telefonszám görgetés közben is látszik", async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 760 });
    for (const path of PAGES) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} @${width}: vízszintes görgetés`).toBeLessThanOrEqual(0);
      const small = await page.locator(".btn:visible").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent));
      expect(small, `${path}: túl kicsi gomb`).toEqual([]);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
      // a teljes telefonszámot mutató, állandóan látható hívásgomb (mobilon az alsó sáv, asztalin a fejléc)
      const call = page.locator("a.sticky-call:visible");
      await expect(call, `${path} @${width}: állandó hívásgomb`).toHaveCount(1);
      await expect(call).toBeInViewport();
      await expect(call).toContainText("+36 30 335 2249");
      const box = (await call.boundingBox())!;
      expect(box.x + box.width, `${path} @${width}: a hívásgomb kilóg`).toBeLessThanOrEqual(width);
      // a lábléc alja nem bújik a sáv alá
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const last = (await page.locator("footer p").last().boundingBox())!;
      expect(last.y + last.height, `${path} @${width}: a lábléc a hívósáv alatt`).toBeLessThanOrEqual(box.y + 1);
    }
  }
});

test("a főoldal tömör: mobilon legfeljebb 8 képernyőnyi", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 700, "csak mobilon");
  await page.goto("/");
  const screens = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
  expect(screens).toBeLessThan(8);
});

test("mobilmenü: párbeszédablak, a fókusz nem szökik a háttérbe, Esc után visszatér a gombra", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 1024, "csak mobil és tablet nézetben");
  await page.goto("/");
  const toggle = page.locator('button[aria-controls="mobil-menu"]');
  await toggle.click();
  const menu = page.getByRole("dialog", { name: "Menü" });
  await expect(menu).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  for (let i = 0; i < 18; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("header")), `${i + 1}. Tab`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await menu.getByRole("link", { name: "Kertépítés" }).click();
  await expect(page).toHaveURL("/kertepites");
  await expect(menu).toBeHidden();
});
