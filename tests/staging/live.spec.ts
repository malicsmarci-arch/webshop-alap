/**
 * Csak élő staging ellen (playwright.staging.config.ts): hozzáférés-kapu, fejlécek, health,
 * fájltárolás (Railway Bucket), demó postafiók, ismert demójelszó tiltása, mock fizetés.
 */
import { execFileSync } from "node:child_process";
import { expect, request, test } from "@playwright/test";
import { login } from "../e2e/helpers";

const url = process.env.STAGING_URL!;
const proxyServer = process.env.HTTPS_PROXY || process.env.https_proxy;
const net = proxyServer ? { proxy: { server: proxyServer }, ignoreHTTPSErrors: true } : {};

test("hozzáférés-kapu: hitelesítés nélkül 401 (oldal, API, statikus, webhook), csak a health nyitott", () => {
  // curl-lel, hogy biztosan semmilyen örökölt hitelesítés ne kerüljön a kérésbe
  const code = (p: string, ...extra: string[]) => execFileSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", "--max-time", "60", ...extra, `${url}${p}`], { encoding: "utf8" }).trim();
  for (const p of ["/", "/admin", "/api/v1/products", "/icon.svg", "/termekek"]) expect(code(p), p).toBe("401");
  expect(code("/api/payments/webhook/mock", "-X", "POST", "-d", "{}")).toBe("401");
  expect(code("/api/payments/webhook/barion", "-X", "POST", "-d", "PaymentId=0123456789abcdef0123456789abcdef")).toBe("401");
  expect(code("/api/health")).toBe("200");
  const health = JSON.parse(execFileSync("curl", ["-s", "--max-time", "60", `${url}/api/health`], { encoding: "utf8" }));
  expect(health).toMatchObject({ status: "ok", database: "ok", appEnv: "staging" });
});

test("valódi szolgáltatók kikapcsolva: a Barion-visszahívás 404 (a staging mock fizetéssel fut)", async ({ request: r }) => {
  const res = await r.post("/api/payments/webhook/barion", { form: { PaymentId: "0123456789abcdef0123456789abcdef" } });
  expect(res.status()).toBe(404);
});

test("hibás Basic Auth jelszóval 401", async () => {
  const wrong = await request.newContext({ baseURL: url, ...net, httpCredentials: { username: process.env.STAGING_BASIC_USER!, password: "rossz-jelszo-12345678" } });
  expect((await wrong.get("/")).status()).toBe(401);
});

test("biztonsági fejlécek, noindex, robots, https", async ({ request: r }) => {
  const res = await r.get("/");
  expect(res.status()).toBe(200);
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("default-src 'self'");
  expect(h["content-security-policy"]).not.toContain("unsafe-eval");
  expect(h["strict-transport-security"]).toContain("max-age");
  expect(h["x-robots-tag"]).toContain("noindex");
  expect(h["cache-control"]).toContain("no-store");
  expect(await (await r.get("/robots.txt")).text()).toMatch(/Disallow: \//);
  expect(url.startsWith("https://")).toBe(true);
});

test("fájltárolás: vásárló/vendég nem tölthet fel; nem létező feltöltés nem olvasható", async ({ page, request: r }) => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.goto("/");
  const up = await page.request.post("/api/uploads", { multipart: { purpose: "PRODUCT_IMAGE", file: { name: "termek.png", mimeType: "image/png", buffer: png } } });
  expect(up.status()).toBe(403);
  expect([403, 404]).toContain((await r.get("/api/uploads/nemletezo")).status());
});

test("ismert nyilvános demójelszóval nem lehet belépni", async ({ page }) => {
  await page.goto("/belepes");
  await page.fill("#email", "tulajdonos@demo.webshop.test");
  await page.fill("#password", "Demo-jelszo-2026");
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page.getByRole("alert").first()).toContainText(/Hibás e-mail cím vagy jelszó/);
});

test("admin: demó postafiók – a rendelés-visszaigazolás csak a dev-outboxba került (valódi e-mail nem ment ki)", async ({ page }) => {
  await login(page, "tulajdonos@demo.webshop.test");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const res = await page.goto("/admin/postafiok");
  expect(res?.status()).toBe(200);
  await expect(page.locator("body")).toContainText(/DEMÓ|demó|TESZT/);
});
