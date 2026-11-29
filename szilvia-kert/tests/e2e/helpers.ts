import type { Page } from "@playwright/test";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Választólapka (jelölőnégyzet / rádió) bejelölése a felirata alapján. */
export async function pick(page: Page, label: string) {
  await page.locator("label.choice").filter({ hasText: new RegExp(`^\\s*${esc(label)}`) }).locator("input").check();
}
