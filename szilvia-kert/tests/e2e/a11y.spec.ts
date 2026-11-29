import AxeBuilder from "@axe-core/playwright";
import { pick } from "./helpers";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/szolgaltatasok", "/szolgaltatasok/funyiras-gyepapolas", "/szolgaltatasi-terulet", "/rolam", "/ajanlatkeres", "/referenciak", "/adatkezeles", "/admin/belepes"];

for (const path of PAGES) {
  test(`akadálymentesség (axe, WCAG 2.1 AA): ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0]?.target}`)).toEqual([]);
  });
}

test("akadálymentesség: az űrlap 2. és 3. lépése", async ({ page }) => {
  await page.goto("/ajanlatkeres");
  await pick(page, "Fűnyírás, gyepápolás");
  await pick(page, "Egyszeri munka");
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await pick(page, "Keszthely");
  let r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await page.getByRole("button", { name: "Ajánlatkérés elküldése" }).click();
  r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
});

test("billentyűzettel végigjárható: ugrólink, fókusz a lépés címsorán", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Ugrás a tartalomra" })).toBeFocused();
  await page.goto("/ajanlatkeres");
  await expect(page.locator("form")).toHaveAttribute("aria-busy", "false"); // megvárjuk, míg az űrlap interaktív
  await page.getByRole("checkbox", { name: "Fűnyírás, gyepápolás" }).focus();
  await page.keyboard.press("Space");
  await page.getByRole("radio", { name: "Egyszeri munka" }).focus();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Tovább", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Meséljen a kertről" })).toBeFocused();
});
