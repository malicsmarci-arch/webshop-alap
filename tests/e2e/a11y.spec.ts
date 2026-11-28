import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { noConsentBanner } from "./helpers";

test.beforeEach(async ({ page }) => noConsentBanner(page));

for (const path of ["/", "/termekek", "/termek/keramia-bogre-3dl", "/termek/asztali-led-lampa", "/kosar", "/belepes", "/partnereknek", "/utmutatok/rendeles-menete"]) {
  test(`akadálymentesség (WCAG 2.1 AA, axe): ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).disableRules(["region"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    if (serious.length) console.log(JSON.stringify(serious.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target) })), null, 1));
    expect(serious).toEqual([]);
  });
}
