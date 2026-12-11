import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/szolgaltatasok", "/szolgaltatasok/funyiras", "/kertepites", "/szolgaltatasi-terulet", "/rolunk", "/kapcsolat", "/referenciak", "/adatkezeles", "/impresszum"];

for (const path of PAGES) {
  test(`akadálymentesség (axe, WCAG 2.1 AA): ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0]?.target}`)).toEqual([]);
  });
}

test("billentyűzettel: az első Tab az ugrólinkre visz", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Ugrás a tartalomra" })).toBeFocused();
});
