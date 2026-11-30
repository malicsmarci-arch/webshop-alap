import { expect, test } from "@playwright/test";

const PAGES = ["/", "/szolgaltatasok", "/szolgaltatasok/funyiras-gyepapolas", "/szolgaltatasok/sovenyvagas-metszes", "/szolgaltatasok/gyommentesites-agyasgondozas", "/szolgaltatasok/kerti-takaritas-rendbetetel", "/szolgaltatasok/ultetes-kertepites", "/szolgaltatasok/rendszeres-kertfenntartas", "/szolgaltatasi-terulet", "/rolam", "/ajanlatkeres", "/referenciak", "/adatkezeles", "/impresszum"];

test("minden oldal betölt: egy H1, egyedi cím és leírás, canonical, érvényes JSON-LD, konzolhiba nélkül", async ({ page }) => {
  const titles = new Map<string, string>();
  const descriptions = new Map<string, string>();
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(`${page.url()}: ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  for (const path of PAGES) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.locator("h1"), path).toHaveCount(1);
    const title = await page.title();
    const desc = await page.locator('meta[name="description"]').getAttribute("content");
    expect(title.length, `${path} title`).toBeGreaterThan(15);
    expect(title.length, `${path} title: ${title}`).toBeLessThanOrEqual(75);
    expect(desc?.length ?? 0, `${path} description`).toBeGreaterThan(60);
    expect(titles.has(title), `ismétlődő cím: ${title} (${path}, ${titles.get(title)})`).toBe(false);
    expect(descriptions.has(desc!), `ismétlődő leírás: ${path}`).toBe(false);
    titles.set(title, path);
    descriptions.set(desc!, path);
    expect(await page.locator('link[rel="canonical"]').getAttribute("href"), path).toBe(`http://localhost:3100${path === "/" ? "" : path}`);
    expect(await page.locator("html").getAttribute("lang")).toBe("hu");
    for (const raw of await page.locator('script[type="application/ld+json"]').allTextContents()) expect(() => JSON.parse(raw), path).not.toThrow();
    // címsor-hierarchia: nincs kihagyott szint
    const levels = await page.locator("main h1, main h2, main h3, main h4").evaluateAll((els) => els.map((e) => Number(e.tagName[1])));
    for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1], `${path}: h${levels[i - 1]} → h${levels[i]}`).toBeLessThanOrEqual(1);
    // minden képnek van alt szövege
    expect(await page.locator("img:not([alt])").count(), `${path}: alt nélküli kép`).toBe(0);
  }
  expect(errors).toEqual([]);
});

test("nincs törött belső hivatkozás", async ({ page, request }) => {
  const seen = new Set<string>();
  for (const path of PAGES) {
    await page.goto(path);
    const hrefs = await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
    hrefs.forEach((h) => seen.add(h.split("#")[0]));
    // a horgonyok célja létezik
    for (const h of hrefs.filter((x) => x.includes("#") && x.split("#")[0] === path)) await expect(page.locator(`[id="${h.split("#")[1]}"]`), h).toHaveCount(1);
  }
  for (const href of seen) expect((await request.get(href)).status(), href).toBe(200);
});

test("strukturált adatok: LocalBusiness a főoldalon, Service és GYIK a szolgáltatásoldalon", async ({ page }) => {
  await page.goto("/");
  const home = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t));
  const biz = home.find((d) => d["@type"] === "LocalBusiness");
  expect(biz.address.addressLocality).toBe("Keszthely");
  expect(biz.areaServed.map((a: { name: string }) => a.name)).toContain("Hévíz");
  expect(biz.telephone).toBe("+36301234567");
  expect(home.some((d) => d["@type"] === "FAQPage")).toBe(true);
  await page.goto("/szolgaltatasok/sovenyvagas-metszes");
  const svc = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t));
  expect(svc.map((d) => d["@type"])).toEqual(expect.arrayContaining(["Service", "FAQPage", "BreadcrumbList", "LocalBusiness"]));
});

test("404, átirányítás, robots, sitemap, biztonsági fejlécek", async ({ page, request }) => {
  const nf = await page.goto("/nincs-ilyen-oldal");
  expect(nf?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("benőtte a gaz");
  await expect(page.getByRole("link", { name: "Vissza a főoldalra" })).toBeVisible();
  expect((await request.get("/szolgaltatasok/nincs-ilyen")).status()).toBe(404);

  const redirect = await request.get("/kapcsolat", { maxRedirects: 0 });
  expect(redirect.status()).toBe(308);
  expect(redirect.headers().location).toBe("/ajanlatkeres");

  // Indexelés alapból tiltva (élesítéskor PUBLIC_INDEXING=true). A tiltás a noindex fejléc ÉS meta-címke;
  // a robots.txt szándékosan NEM tiltja a bejárást, különben a robot nem látná a noindex jelzést.
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).not.toMatch(/^Disallow: \/$/m);
  expect(robots).toContain("Disallow: /admin");
  expect(robots).not.toContain("Sitemap:");
  const home = await request.get("/");
  expect(home.headers()["x-robots-tag"]).toContain("noindex");
  for (const path of ["/", "/szolgaltatasok/funyiras-gyepapolas", "/rolam", "/ajanlatkeres", "/adatkezeles"]) {
    await page.goto(path);
    expect(await page.locator('meta[name="robots"]').getAttribute("content"), `${path}: noindex meta`).toContain("noindex");
  }
  expect(home.headers()["content-security-policy"]).toContain("default-src 'self'");
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");

  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const p of ["/szolgaltatasok/funyiras-gyepapolas", "/szolgaltatasi-terulet", "/ajanlatkeres"]) expect(sitemap).toContain(p);
  expect(sitemap).not.toContain("/referenciak"); // üres galéria nem kerül a sitemapbe
  expect(sitemap).not.toContain("/admin");
});

test("navigáció és CTA-k: a szolgáltatásoldal gombja előre kijelöli a munkát", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Fő navigáció" }).getByRole("link", { name: "Szolgáltatások" }).click();
  await expect(page).toHaveURL("/szolgaltatasok");
  await page.getByRole("link", { name: "Sövényvágás és metszés" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sövényvágás");
  await page.locator("main").getByRole("link", { name: "Ajánlatot kérek" }).first().click();
  await expect(page).toHaveURL("/ajanlatkeres?munka=soveny");
  await expect(page.getByRole("checkbox", { name: "Sövény, bokrok, metszés" })).toBeChecked();
  // telefon és e-mail: kattintható, helyes formátum
  await expect(page.locator('main a[href="tel:+36301234567"]')).toBeVisible();
  await expect(page.locator('main a[href="mailto:teszt@example.com"]')).toBeVisible();
});

test("a főoldal az aktuális hónap teendőit mutatja", async ({ page }) => {
  await page.goto("/");
  const month = new Intl.DateTimeFormat("hu-HU", { timeZone: "Europe/Budapest", month: "long" }).format(new Date());
  await expect(page.getByText(new RegExp(`^${month} a kertben$`, "i"))).toBeVisible();
  await expect(page.locator('[aria-current="date"]')).toContainText("Most időszerű");
});

test("a JavaScript-darabok kódolt zárójeles címen is betöltenek (proxy/CDN-normalizálás)", async ({ page, request }) => {
  // Regresszió: a Railway-stagingen a `(site)` útvonalcsoport darabjai `%28site%29` formában 404-et adtak,
  // ezért a szolgáltatásoldalakon „Loading chunk failed” hiba keletkezett.
  const chunks = new Set<string>();
  for (const path of ["/", "/szolgaltatasok/funyiras-gyepapolas", "/ajanlatkeres"]) {
    await page.goto(path);
    for (const src of await page.locator("script[src]").evaluateAll((els) => els.map((e) => e.getAttribute("src")!))) if (src.includes("(")) chunks.add(src);
  }
  expect(chunks.size).toBeGreaterThan(0);
  for (const src of chunks) {
    const encoded = src.replace(/\(/g, "%28").replace(/\)/g, "%29");
    expect((await request.get(src)).status(), src).toBe(200);
    expect((await request.get(encoded)).status(), encoded).toBe(200);
  }
});

test("egyik oldal sem sérti a saját biztonsági szabályát (CSP)", async ({ page }) => {
  // Regresszió: a zod 4 `new Function` próbája minden oldalon CSP-sértést jelentett a böngészőben.
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`));
  });
  for (const path of PAGES) {
    await page.goto(path, { waitUntil: "networkidle" });
    expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp), path).toEqual([]);
  }
  // az űrlap használata közben sem (a validáció a böngészőben is fut)
  await page.goto("/ajanlatkeres");
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await expect(page.getByText("Válasszon legalább egy munkát.")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
});
