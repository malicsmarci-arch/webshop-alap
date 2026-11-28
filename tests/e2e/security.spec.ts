import { expect, test } from "@playwright/test";
import { login, noConsentBanner } from "./helpers";

test.beforeEach(async ({ page }) => noConsentBanner(page));

test("admin belépés nélkül nem érhető el", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/belepes\?next=%2Fadmin|\/belepes\?next=\/admin/);
});

test("lakossági vásárló nem lát admin felületet", async ({ page }) => {
  await login(page, "vasarlo@demo.webshop.test");
  await page.goto("/admin");
  await expect(page).not.toHaveURL(/\/admin/);
});

test("biztonsági fejlécek és noindex fejlesztésben", async ({ request }) => {
  const r = await request.get("/");
  expect(r.headers()["x-robots-tag"]).toContain("noindex");
  expect(r.headers()["x-content-type-options"]).toBe("nosniff");
  expect(r.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect(r.headers()["x-powered-by"]).toBeUndefined();
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /");
});

test("hamis fizetési webhook elutasítva", async ({ request }) => {
  const r = await request.post("/api/payments/webhook/mock", { data: JSON.stringify({ providerRef: "MOCK-x", status: "SUCCEEDED" }), headers: { "x-mock-signature": "deadbeef", "content-type": "application/json" } });
  expect(r.status()).toBe(400);
});

test("feltöltés: belépés nélkül tiltott, nem létező feltöltés nem olvasható", async ({ request }) => {
  const r = await request.post("/api/uploads", { multipart: { file: { name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("<script>alert(1)</script>") }, purpose: "PRODUCT_IMAGE" } });
  expect([401, 403]).toContain(r.status());
  const g = await request.get("/api/uploads/nemletezo");
  expect(g.status()).toBe(404);
});

test("rendelésoldal token nélkül nem érhető el", async ({ page }) => {
  const r = await page.goto("/rendeles/WEB-2026-00001");
  expect(r?.status()).toBe(404);
});
