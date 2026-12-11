import { expect, test } from "@playwright/test";

const PAGES = ["/", "/szolgaltatasok", "/szolgaltatasok/funyiras", "/szolgaltatasok/sovenynyiras", "/szolgaltatasok/fukaszalas-terulettisztitas", "/szolgaltatasok/gyepszelloztetes-gyepfelujitas", "/szolgaltatasok/metszes-disznovenyapolas", "/szolgaltatasok/tavaszi-oszi-kertrendezes", "/szolgaltatasok/rendszeres-kertfenntartas", "/kertepites", "/szolgaltatasi-terulet", "/rolunk", "/kapcsolat", "/referenciak", "/adatkezeles", "/impresszum"];
const PHONE = "tel:+36303352249";

test("minden oldal betölt: egy H1, egyedi cím és leírás, canonical, érvényes JSON-LD, konzolhiba és CSP-sértés nélkül", async ({ page }) => {
  const titles = new Map<string, string>();
  const descriptions = new Map<string, string>();
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(`${page.url()}: ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  for (const path of PAGES) {
    const res = await page.goto(path, { waitUntil: "networkidle" });
    expect(res?.status(), path).toBe(200);
    await expect(page.locator("h1"), path).toHaveCount(1);
    const title = await page.title();
    const desc = await page.locator('meta[name="description"]').getAttribute("content");
    expect(title.length, `${path} title: ${title}`).toBeLessThanOrEqual(75);
    expect(title.length, `${path} title`).toBeGreaterThan(15);
    expect(desc?.length ?? 0, `${path} description`).toBeGreaterThan(60);
    expect(titles.has(title), `ismétlődő cím: ${title} (${path}, ${titles.get(title)})`).toBe(false);
    expect(descriptions.has(desc!), `ismétlődő leírás: ${path}`).toBe(false);
    titles.set(title, path);
    descriptions.set(desc!, path);
    expect(await page.locator('link[rel="canonical"]').getAttribute("href"), path).toBe(`http://localhost:3100${path === "/" ? "" : path}`);
    expect(await page.locator("html").getAttribute("lang")).toBe("hu");
    for (const raw of await page.locator('script[type="application/ld+json"]').allTextContents()) expect(() => JSON.parse(raw), path).not.toThrow();
    const levels = await page.locator("main h1, main h2, main h3, main h4").evaluateAll((els) => els.map((e) => Number(e.tagName[1])));
    for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1], `${path}: h${levels[i - 1]} → h${levels[i]}`).toBeLessThanOrEqual(1);
    expect(await page.locator("img:not([alt])").count(), `${path}: alt nélküli kép`).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp), `${path}: CSP`).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test("a kapcsolattartás kizárólag telefonon: minden oldalon van hívásgomb, sehol nincs e-mail-cím vagy űrlap", async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    // a fejlécben mindig ott a szám
    await expect(page.locator("header a.sticky-call"), `${path}: fejléc`).toBeVisible();
    await expect(page.locator("header a.sticky-call")).toContainText("+36 30 335 2249");
    expect(await page.locator(`a[href="${PHONE}"]`).count(), `${path}: hívásgombok`).toBeGreaterThanOrEqual(2);
    expect(await page.locator('a[href^="mailto:"]').count(), `${path}: mailto`).toBe(0);
    expect(await page.locator("form, input, textarea").count(), `${path}: űrlapelem`).toBe(0);
    // minden tel: hivatkozás ugyanarra a számra mutat
    const tels = await page.locator('a[href^="tel:"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
    expect(tels, path).toEqual([PHONE]);
    if (path !== "/impresszum" && path !== "/adatkezeles") expect((await page.locator("body").innerText()).includes("@"), `${path}: e-mail-cím a szövegben`).toBe(false);
  }
});

test("a szövegek többes szám első személyűek, a márkanév Silvania kert", async ({ page }) => {
  const singular = /\b(vállalom|vagyok|dolgozom|jövök|megnézem|megírom|megmondom|elvégzem|összegyűjtöm|elszállítom|rólam)\b/i;
  for (const path of PAGES) {
    await page.goto(path);
    const text = await page.locator("body").innerText();
    expect(text.match(singular)?.[0], `${path}: egyes szám első személy`).toBeUndefined();
    expect(text).toContain("Silvania kert");
    expect(text).not.toMatch(/Szilvia kertje|Szilvia Kertgondozás/);
  }
});

test("főoldal: hat szolgáltatás Szilvia sorrendjében, erősségek, aktuális hónap", async ({ page }) => {
  await page.goto("/");
  const tiles = page.locator("#szolgaltatasok + ul a");
  await expect(tiles).toHaveText([/Fűnyírás, traktoros fűnyírás/, /Sövénynyírás, formázás/, /Fűkaszálás, területtisztítás/, /Gyepszellőztetés, gyepfelújítás/, /Metszés, dísznövényápolás/, /Tavaszi és őszi kertrendezés/]);
  for (const s of ["Szakirányú végzettség", "Közel 20 év tapasztalat", "Helyi, megbízható", "Rugalmas időpont"]) await expect(page.getByText(s, { exact: true })).toBeVisible();
  const month = new Intl.DateTimeFormat("hu-HU", { timeZone: "Europe/Budapest", month: "long" }).format(new Date());
  // kertészeti naptár: mind a 12 hónap, az aktuális kiemelve és elöl
  await expect(page.getByRole("heading", { name: "A kert éve: mit mikor érdemes elvégezni" })).toBeVisible();
  const months = page.getByRole("list", { name: "Kerti teendők hónapról hónapra" }).locator("> li");
  await expect(months).toHaveCount(12);
  await expect(months.first()).toHaveAttribute("aria-current", "date");
  await expect(months.first()).toContainText(new RegExp(month, "i"));
  await expect(months.first()).toContainText("Most időszerű");
  await expect(page.getByText("A kertfotók illusztrációk.")).toBeVisible();
});

test("navigáció: Kertépítés külön menüpont; nincs törött belső hivatkozás", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Fő navigáció" }).getByRole("link", { name: "Kertépítés" }).click();
  await expect(page).toHaveURL("/kertepites");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Kertépítés");
  await expect(page.getByText("Füvesítés", { exact: true })).toBeVisible();
  const seen = new Set<string>();
  for (const path of PAGES) {
    await page.goto(path);
    const hrefs = await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
    hrefs.forEach((h) => seen.add(h.split("#")[0]));
    for (const h of hrefs.filter((x) => x.includes("#") && x.split("#")[0] === path)) await expect(page.locator(`[id="${h.split("#")[1]}"]`), h).toHaveCount(1);
  }
  for (const href of seen) expect((await request.get(href)).status(), href).toBe(200);
});

test("strukturált adatok, 404, átirányítások, robots, sitemap, fejlécek", async ({ page, request }) => {
  await page.goto("/");
  const home = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t));
  const biz = home.find((d) => d["@type"] === "LocalBusiness");
  expect(biz).toMatchObject({ name: "Silvania kert", telephone: "+36303352249" });
  expect(biz.email).toBeUndefined();
  await page.goto("/szolgaltatasok/sovenynyiras");
  const svc = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t));
  expect(svc.map((d) => d["@type"])).toEqual(expect.arrayContaining(["Service", "FAQPage", "BreadcrumbList", "LocalBusiness"]));

  expect((await page.goto("/nincs-ilyen-oldal"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("benőtte a gaz");
  expect((await request.get("/szolgaltatasok/nincs-ilyen")).status()).toBe(404);
  for (const [from, to] of [["/ajanlatkeres", "/kapcsolat"], ["/rolam", "/rolunk"], ["/szolgaltatasok/kertepites", "/kertepites"]]) {
    const r = await request.get(from, { maxRedirects: 0 });
    expect(r.status(), from).toBe(308);
    expect(r.headers().location, from).toBe(to);
  }
  // a megszűnt űrlap és admin végpontjai nem léteznek
  for (const gone of ["/admin", "/admin/belepes", "/api/ajanlat", "/api/ajanlat/foto"]) expect((await request.get(gone)).status(), gone).toBe(404);

  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).not.toMatch(/^Disallow: \/$/m);
  expect(robots).not.toContain("Sitemap:");
  const res = await request.get("/");
  expect(res.headers()["x-robots-tag"]).toContain("noindex");
  expect(res.headers()["content-security-policy"]).toContain("default-src 'self'");
  expect(await page.goto("/").then(() => page.locator('meta[name="robots"]').getAttribute("content"))).toContain("noindex");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const p of ["/szolgaltatasok/funyiras", "/kertepites", "/kapcsolat", "/rolunk"]) expect(sitemap).toContain(p);
  expect(sitemap).not.toContain("/referenciak");
  expect(sitemap).toContain("<lastmod>20");
});

test("a JavaScript-darabok kódolt zárójeles címen is betöltenek (proxy/CDN-normalizálás)", async ({ page, request }) => {
  const chunks = new Set<string>();
  for (const path of ["/", "/szolgaltatasok/funyiras", "/kapcsolat"]) {
    await page.goto(path);
    for (const src of await page.locator("script[src]").evaluateAll((els) => els.map((e) => e.getAttribute("src")!))) if (src.includes("(")) chunks.add(src);
  }
  expect(chunks.size).toBeGreaterThan(0);
  for (const src of chunks) expect((await request.get(src.replace(/\(/g, "%28").replace(/\)/g, "%29"))).status(), src).toBe(200);
});

test("a hívásgombra kattintás névtelen eseményt küld; az eseményvégpont csak ismert eseményt fogad", async ({ page, request }) => {
  // a sendBeacon törzsét a tesztkörnyezet nem látja, ezért a hívást a lapon belül rögzítjük
  await page.addInitScript(() => {
    const w = window as unknown as { __beacons: Promise<string>[] };
    w.__beacons = [];
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => {
      w.__beacons.push((data as Blob).text().then((t) => `${url} ${t}`));
      return true;
    };
  });
  await page.goto("/kapcsolat");
  await page.evaluate(() => document.querySelector<HTMLAnchorElement>('main a[href^="tel:"]')!.addEventListener("click", (e) => e.preventDefault()));
  await page.locator('main a[href^="tel:"]').first().click();
  const beacons = await page.evaluate(() => Promise.all((window as unknown as { __beacons: Promise<string>[] }).__beacons));
  const call = beacons.find((b) => b.includes("phone_click"))!;
  expect(call.startsWith("/api/esemeny ")).toBe(true);
  expect(JSON.parse(call.slice(call.indexOf("{")))).toMatchObject({ name: "phone_click", path: "/kapcsolat", detail: "kapcsolat" });
  expect((await request.post("/api/esemeny", { data: { name: "phone_click", path: "/" } })).status()).toBe(200);
  expect((await request.post("/api/esemeny", { data: { name: "barmi" } })).status()).toBe(400);
  expect((await request.post("/api/esemeny", { data: { name: "phone_click", detail: "x".repeat(2000) } })).status()).toBe(413);
});
