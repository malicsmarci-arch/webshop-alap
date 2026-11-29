import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { E2E_ADMIN_PASSWORD } from "../../playwright.config";

/** Biztonsági regressziós tesztek – az élesítés előtti audit megállapításaihoz (P0-1, P1-1, P1-3, P1-4). */
const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL ?? "postgresql://szilvia:szilvia_dev@localhost:5432/szilvia_kert_test" });
test.afterAll(() => db.$disconnect());

const SECRET = { name: "Titkos Tamás", phone: "+36207776655", email: "titkos.tamas@example.com", message: "SZIGORUAN-BIZALMAS-LEIRAS" };
const base = { services: ["soveny"], frequency: "egyszeri", settlement: "Keszthely", photoIds: [], contactPreference: "telefon", consent: true, elapsedMs: 9000 };
const tree = (segments: unknown) => encodeURIComponent(JSON.stringify(segments));

test("P0-1: az admin oldalak tartalma részleges (RSC) lekéréssel sem érhető el bejelentkezés nélkül", async ({ playwright, baseURL }) => {
  const ip = { "x-forwarded-for": "198.51.100.31" };
  const anon = await playwright.request.newContext({ baseURL, extraHTTPHeaders: ip });
  const created = await anon.post("/api/ajanlat", { data: { ...base, ...SECRET, draftToken: "sec-p0-token-0123456789" } });
  expect(created.status()).toBe(200);
  const { reference } = await created.json();
  const quote = await db.quoteRequest.findUniqueOrThrow({ where: { reference } });

  const leaks = (body: string) => [SECRET.name, SECRET.phone, SECRET.email, SECRET.message, reference].filter((s) => body.includes(s));
  const listTree = tree(["", { children: ["admin", { children: ["(vedett)", { children: ["__PAGE__", {}, null, null] }, null, null] }, null, null] }, null, null, true]);
  const detailTree = tree(["", { children: ["admin", { children: ["(vedett)", { children: ["ajanlat", { children: [["id", quote.id, "d"], { children: ["__PAGE__", {}, null, null] }, null, null] }, null, null] }, null, null] }, null, null] }, null, null, true]);

  // minden variáció: sima kérés, RSC, RSC a „már betöltött layout” állítással, előtöltés
  const variants: Record<string, string>[] = [{}, { RSC: "1" }, { RSC: "1", "Next-Router-Prefetch": "1" }, { RSC: "1", "Next-Router-State-Tree": listTree }, { RSC: "1", "Next-Router-State-Tree": detailTree }];
  for (const path of ["/admin", `/admin/ajanlat/${quote.id}`, "/admin?allapot=NEW"]) {
    for (const headers of variants) {
      const res = await anon.get(path, { headers, maxRedirects: 0 });
      expect(leaks(await res.text()), `${path} ${JSON.stringify(Object.keys(headers))} → ${res.status()}`).toEqual([]);
    }
  }
  // szerverakciók és a fotóvégpont bejelentkezés nélkül
  expect((await anon.get("/api/admin/foto/barmi")).status()).toBe(401);

  // ellenpróba: bejelentkezve ugyanez a kérés tartalmazza az adatokat (a teszt tehát valóban a jogosultságot méri)
  const admin = await playwright.request.newContext({ baseURL, extraHTTPHeaders: ip });
  const page = await (await playwright.chromium.launch()).newPage({ baseURL });
  await page.goto("/admin/belepes");
  await page.getByLabel("Jelszó").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page).toHaveURL("/admin");
  const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
  await page.context().browser()?.close();
  const authed = await admin.get(`/admin/ajanlat/${quote.id}`, { headers: { cookie } });
  expect(leaks(await authed.text()).length).toBeGreaterThan(2);
  await db.quoteRequest.delete({ where: { id: quote.id } });
});

test("P1-1: robotgyanús beküldés is mentésre kerül (Kéretlen), a siker mindig azonosítóval jár", async ({ playwright, baseURL }) => {
  const anon = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": "198.51.100.32" } });
  for (const [name, extra] of [["Mezes Bodon", { hp: "https://pelda.hu" }], ["Gyors Geza", { elapsedMs: 900 }]] as const) {
    const res = await anon.post("/api/ajanlat", { data: { ...base, name, phone: "+36201112233", email: "valaki@example.com", message: "", draftToken: `sec-p11-${name.replace(/\W/g, "")}-0123456789`, ...extra } });
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.reference).toMatch(/^K-[A-Z0-9]{5}$/);
    const saved = await db.quoteRequest.findUniqueOrThrow({ where: { reference: json.reference } });
    // megvan, de nem megy róla értesítés és visszaigazolás
    expect(saved).toMatchObject({ name, status: "SPAM", notifyStatus: "SKIPPED", customerMail: "SKIPPED" });
  }
});

test("P1-1: a felület nem mutat sikert, ha a szerver nem igazolta vissza a mentést", async ({ page }) => {
  await page.route("**/api/ajanlat", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, reference: null }) }));
  await page.goto("/ajanlatkeres");
  await page.locator("label.choice").filter({ hasText: /^\s*Fűnyírás/ }).locator("input").check();
  await page.locator("label.choice").filter({ hasText: /^\s*Egyszeri/ }).locator("input").check();
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await page.locator("label.choice").filter({ hasText: /^\s*Hévíz/ }).locator("input").check();
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await page.getByLabel("Név").fill("Nincs Mentve");
  await page.getByLabel("Telefonszám").fill("06301112233");
  await page.getByRole("checkbox", { name: /Hozzájárulok/ }).check();
  await page.getByRole("button", { name: "Ajánlatkérés elküldése" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /nem sikerült/ })).toBeVisible();
  await expect(page.getByText("Megkaptam, köszönöm!")).toHaveCount(0);
  await expect(page.getByLabel("Név")).toHaveValue("Nincs Mentve"); // az adatok megmaradnak az újrapróbáláshoz
});

test("P1-3: túlméretes törzs Content-Length nélkül is 413, nem kerül a memóriába", async ({ baseURL }) => {
  const boundary = "----audit";
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="draftToken"\r\n\r\nsec-p13-token-0123456789\r\n--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="nagy.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`);
  const chunk = Buffer.alloc(512 * 1024, 0x41);
  let sent = 0;
  // Adatfolyam Content-Length nélkül (chunked), összesen 9,5 MB – a 8 MB-os korlát fölött.
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent === 0) controller.enqueue(head);
      if (sent >= 19) return controller.close();
      controller.enqueue(chunk);
      sent++;
    },
  });
  const res = await fetch(`${baseURL}/api/ajanlat/foto`, { method: "POST", body: stream, duplex: "half", headers: { "content-type": `multipart/form-data; boundary=${boundary}`, "x-forwarded-for": "198.51.100.33" } } as RequestInit);
  expect(res.status).toBe(413);
  expect((await res.json()).code).toBe("too_large");
  // semmi nem került tárolásra ebből a kérésből
  expect(await db.quotePhoto.count({ where: { draftToken: "sec-p13-token-0123456789" } })).toBe(0);

  const big = await fetch(`${baseURL}/api/ajanlat`, { method: "POST", body: JSON.stringify({ message: "x".repeat(100_000) }), headers: { "content-type": "application/json" } });
  expect(big.status).toBe(413);
});

test("P1-4: az admin belépés próbálkozás-korlátja hamisított kliens-IP-vel sem kerülhető meg", async ({ playwright, baseURL }) => {
  await db.rateLimitBucket.deleteMany({ where: { key: { startsWith: "admin-login-fail" } } });
  const browser = await playwright.chromium.launch();
  let last = "";
  for (let i = 0; i < 44; i++) {
    // minden próbálkozás más „IP-ről”
    const ctx = await browser.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": `203.0.113.${i + 1}` } });
    const page = await ctx.newPage();
    await page.goto("/admin/belepes");
    await page.getByLabel("Jelszó").fill(`rossz-jelszo-${i}`);
    await page.getByRole("button", { name: "Belépés" }).click();
    last = await page.locator("#login-hiba").innerText();
    await ctx.close();
    if (last.includes("Túl sok")) break;
  }
  expect(last).toContain("Túl sok hibás próbálkozás");
  // zárolás alatt a HELYES jelszó sem enged be új IP-ről
  const ctx = await browser.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": "203.0.113.200" } });
  const page = await ctx.newPage();
  await page.goto("/admin/belepes");
  await page.getByLabel("Jelszó").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page.locator("#login-hiba")).toContainText("Túl sok hibás próbálkozás");
  await browser.close();
  // takarítás, hogy a többi teszt be tudjon lépni
  await db.rateLimitBucket.deleteMany({ where: { key: { startsWith: "admin-login-fail" } } });
});

test("P2-6: kilépés után a korábbi munkamenet-süti azonnal érvénytelen", async ({ page }) => {
  await page.goto("/admin/belepes");
  await page.getByLabel("Jelszó").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page).toHaveURL("/admin");
  const stolen = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
  // érvényes munkamenettel a védett végpont átenged (404 = nincs ilyen fotó, de a jogosultság rendben)
  const probe = () => fetch(new URL("/api/admin/foto/nincs-ilyen", page.url()), { headers: { cookie: stolen } }).then((r) => r.status);
  expect(await probe()).toBe(404);
  await page.getByRole("button", { name: "Kilépés" }).click();
  await expect(page).toHaveURL("/admin/belepes");
  // ugyanaz a (lemásolt) süti kilépés után már nem ér semmit
  expect(await probe()).toBe(401);
});

test("P2-4: ugyanaz a kitöltés újraküldve nem hoz létre második kérést", async ({ playwright, baseURL }) => {
  const anon = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": "198.51.100.34" } });
  const body = { ...base, name: "Dupla Dénes", phone: "+36201112233", email: "", message: "", draftToken: "sec-p24-token-0123456789" };
  const first = await (await anon.post("/api/ajanlat", { data: body })).json();
  // a válasz „elveszett”, a látogató újra megnyomja a gombot – akár párhuzamosan is
  const again = await Promise.all([1, 2, 3].map(async () => (await anon.post("/api/ajanlat", { data: body })).json()));
  for (const r of again) expect(r).toEqual({ ok: true, reference: first.reference });
  expect(await db.quoteRequest.count({ where: { name: "Dupla Dénes" } })).toBe(1);
  // párhuzamos első beküldés: versenyhelyzetben is pontosan egy rekord
  const race = { ...body, name: "Verseny Vera", draftToken: "sec-p24-race-0123456789ab" };
  // külön „kliens-IP”, hogy a kérésfékezés (6/óra) ne szóljon bele
  const racer = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": "198.51.100.35" } });
  const results = await Promise.all([1, 2, 3, 4].map(async () => (await racer.post("/api/ajanlat", { data: race })).json()));
  for (const r of results) expect(r.ok, JSON.stringify(r)).toBe(true);
  expect(new Set(results.map((r) => r.reference)).size).toBe(1);
  expect(await db.quoteRequest.count({ where: { name: "Verseny Vera" } })).toBe(1);
});

test("P2-13: az admin lista érvénytelen szűrővel sem ad szerverhibát", async ({ page }) => {
  await page.goto("/admin/belepes");
  await page.getByLabel("Jelszó").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page).toHaveURL("/admin");
  for (const bad of ["toString", "constructor", "__proto__", "NINCS", "'; DROP TABLE--"]) {
    const res = await page.goto(`/admin?allapot=${encodeURIComponent(bad)}`);
    expect(res?.status(), bad).toBe(200);
    await expect(page.getByRole("link", { name: "Mind", exact: true })).toBeVisible();
  }
});

test("érvényes, több megabájtos feltöltések megbízhatóan megérkeznek (nincs csonka törzs)", async ({ baseURL }) => {
  // Regresszió: a middleware törzspufferelése a 4 MB körüli feltöltések kb. 7%-át csonkolta.
  const { readFileSync } = await import("node:fs");
  const big = readFileSync("tests/fixtures/kert-nagy.jpg");
  const small = readFileSync("tests/fixtures/kert-kicsi.png");
  const outcomes: Record<string, number> = {};
  const one = async (i: number, buf: Buffer, type: string) => {
    const fd = new FormData();
    fd.append("draftToken", `megbizhato-token-0123456789-${i}`);
    fd.append("file", new Blob([new Uint8Array(buf)], { type }), "foto");
    const r = await fetch(`${baseURL}/api/ajanlat/foto`, { method: "POST", body: fd, headers: { "x-forwarded-for": `10.7.${i >> 8}.${i & 255}` } });
    const key = r.status === 200 ? "200" : `${r.status} ${(await r.text()).slice(0, 80)}`;
    outcomes[key] = (outcomes[key] ?? 0) + 1;
    expect(r.headers.get("x-content-type-options")).toBe("nosniff"); // a middleware nélkül is megvannak a fejlécek
  };
  // párosával, ahogy a böngésző két fotót egyszerre tölt fel
  for (let i = 0; i < 80; i += 2) await Promise.all([one(i, big, "image/jpeg"), one(i + 1, small, "image/png")]);
  expect(outcomes).toEqual({ "200": 80 });
  await db.quotePhoto.deleteMany({ where: { draftToken: { startsWith: "megbizhato-token-" } } });
});

test("P2-9: az adatbázisban nincs nyers IP-cím a kérésfékező számlálóiban", async ({ playwright, baseURL }) => {
  const anon = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": "192.0.2.123" } });
  await anon.post("/api/ajanlat", { data: { ...base, name: "Ip Teszt", phone: "+36201112233", email: "", message: "", draftToken: "sec-p29-token-0123456789" } });
  const keys = (await db.rateLimitBucket.findMany({ select: { key: true } })).map((b) => b.key);
  expect(keys.length).toBeGreaterThan(0);
  expect(keys.filter((k) => k.includes("192.0.2") || k.includes("127.0.0.1") || k.includes("198.51.100"))).toEqual([]);
  expect(keys.some((k) => k.startsWith("quote-submit:") && k.length === "quote-submit:".length + 32)).toBe(true);
});

test("P2-10: az adatkezelési tájékoztató a ténylegesen beállított megőrzési időt mutatja; a sitemap lastmod-ot tartalmaz", async ({ page, request }) => {
  await page.goto("/adatkezeles");
  await expect(page.getByText("12 hónap")).toBeVisible();
  await expect(page.getByText("kitöltendő: megőrzési idő")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Visszaélések elleni védelem és naplózás" })).toBeVisible();
  expect(await (await request.get("/sitemap.xml")).text()).toContain("<lastmod>20");
});
