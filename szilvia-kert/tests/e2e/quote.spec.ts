import { pick } from "./helpers";
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { E2E_ADMIN_PASSWORD } from "../../playwright.config";

const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL ?? "postgresql://szilvia:szilvia_dev@localhost:5432/szilvia_kert_test" });
test.afterAll(() => db.$disconnect());

async function stepOne(page: Page) {
  await page.goto("/ajanlatkeres");
  await pick(page, "Fűnyírás, gyepápolás");
  await pick(page, "Rendszeres gondozás");
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Meséljen a kertről" })).toBeVisible();
}

test("hiányzó és hibás adatoknál érthető hibaüzenet, a lépés nem enged tovább", async ({ page }) => {
  await page.goto("/ajanlatkeres");
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await expect(page.getByText("Válasszon legalább egy munkát.")).toBeVisible();
  await expect(page.getByText("Válassza ki, egyszeri vagy rendszeres munkáról van-e szó.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Miben segíthetek?", level: 2 })).toBeVisible();

  await pick(page, "Más, leírom");
  await pick(page, "Egyszeri munka");
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await expect(page.getByText("Adja meg a települést.")).toBeVisible();
  await expect(page.getByText("Írja le pár szóban, miben segíthetek.")).toBeVisible();

  await pick(page, "Máshol");
  await page.getByLabel("Település neve").fill("Cserszegtomaj");
  await page.getByLabel(/Mit kellene elvégezni/).fill("Kerti tó környékének rendbetétele");
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hol érem el?" })).toBeVisible();

  await page.getByRole("button", { name: "Ajánlatkérés elküldése" }).click();
  await expect(page.getByText("Adja meg a nevét.")).toBeVisible();
  await expect(page.getByText(/Adjon meg egy telefonszámot/)).toBeVisible();
  await expect(page.getByText("Az ajánlatkéréshez szükség van a hozzájárulására.")).toBeVisible();
  await expect(page.getByLabel("Név")).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("Név").fill("Teszt Elek");
  await page.getByLabel("Telefonszám").fill("123");
  await page.getByLabel(/E-mail-cím/).fill("nem-email");
  await page.getByRole("button", { name: "Ajánlatkérés elküldése" }).click();
  await expect(page.getByText(/Adjon meg egy telefonszámot/)).toBeVisible();
  await expect(page.getByText("Ez az e-mail-cím hibásnak tűnik.")).toBeVisible();
  expect(await db.quoteRequest.count({ where: { name: "Teszt Elek" } })).toBe(0);
});

test("teljes ajánlatkérés fotókkal: feltöltés, előnézet, eltávolítás, elküldés, megjelenés az adminban", async ({ page, request }) => {
  await stepOne(page);
  await pick(page, "Hévíz");
  await pick(page, "Közepes");

  // hibás fájlok: típus szerint és tartalom szerint is kiszűrve
  await page.locator("#fotok").setInputFiles("tests/fixtures/dokumentum.pdf");
  await expect(page.getByText(/csak fénykép csatolható/)).toBeVisible();
  await page.locator("#fotok").setInputFiles("tests/fixtures/nem-kep.jpg");
  await expect(page.getByText(/nem tudja megnyitni|Csak fénykép tölthető fel/)).toBeVisible();
  await page.getByRole("button", { name: /1\. fotó eltávolítása/ }).click();

  // két valódi kép (az egyik 3000 px széles „telefonos” fotó)
  await page.locator("#fotok").setInputFiles(["tests/fixtures/kert-nagy.jpg", "tests/fixtures/kert-kicsi.png"]);
  const list = page.getByRole("list", { name: "Csatolt fotók" });
  await expect(list.locator("img")).toHaveCount(2);
  await expect(list.getByRole("progressbar")).toHaveCount(0, { timeout: 30_000 });
  await expect(list.getByText("Nem sikerült")).toHaveCount(0);

  // a másodikat eltávolítjuk, majd újra hozzáadjuk
  await page.getByRole("button", { name: /2\. fotó eltávolítása/ }).click();
  await expect(list.locator("img")).toHaveCount(1);
  await page.locator("#fotok").setInputFiles("tests/fixtures/kert-kicsi.png");
  await expect(list.locator("img")).toHaveCount(2);
  await expect(list.getByRole("progressbar")).toHaveCount(0, { timeout: 30_000 });

  await page.getByLabel(/Mit kellene elvégezni/).fill("Kéthetente fűnyírás, 30 m sövény.");
  await page.getByRole("button", { name: "Tovább", exact: true }).click();

  // a „Vissza” megőrzi az adatokat és a fotókat
  await page.getByRole("button", { name: "Vissza" }).click();
  await expect(page.getByLabel(/Mit kellene elvégezni/)).toHaveValue("Kéthetente fűnyírás, 30 m sövény.");
  await expect(list.locator("img")).toHaveCount(2);
  await page.getByRole("button", { name: "Tovább", exact: true }).click();

  const name = `E2E Ügyfél ${test.info().project.name}`;
  await page.getByLabel("Név").fill(name);
  await page.getByLabel("Telefonszám").fill("+36 30 555 1234");
  await page.getByLabel(/E-mail-cím/).fill("ugyfel@example.com");
  await page.getByRole("checkbox", { name: /Hozzájárulok/ }).check();
  await page.getByRole("button", { name: "Ajánlatkérés elküldése" }).click();

  await expect(page.getByRole("heading", { name: "Megkaptam, köszönöm!" })).toBeVisible();
  const reference = (await page.getByText(/^K-[A-Z0-9]{5}$/).textContent())!;

  const saved = await db.quoteRequest.findUniqueOrThrow({ where: { reference }, include: { photos: true } });
  expect(saved).toMatchObject({ name, phone: "+36305551234", email: "ugyfel@example.com", settlement: "Hévíz", services: ["gyepapolas"], frequency: "rendszeres", gardenSize: "kozepes", status: "NEW" });
  expect(saved.photos).toHaveLength(2);
  expect(Math.max(...saved.photos.map((p) => Math.max(p.width, p.height)))).toBeLessThanOrEqual(2000);
  // az eltávolított fotó nem maradt gazdátlanul az adatbázisban
  expect(await db.quotePhoto.count({ where: { draftToken: saved.photos[0].draftToken, quoteId: null } })).toBe(0);

  // a fotók privátak: bejelentkezés nélkül nem érhetők el
  expect((await request.get(`/api/admin/foto/${saved.photos[0].id}`)).status()).toBe(401);
  await page.goto(`/admin/ajanlat/${saved.id}`);
  await expect(page).toHaveURL("/admin/belepes");

  await page.getByLabel("Jelszó").fill("rossz-jelszo");
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page.getByText("Hibás jelszó.")).toBeVisible();
  await page.getByLabel("Jelszó").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Belépés" }).click();
  await expect(page).toHaveURL("/admin");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("Kéthetente fűnyírás, 30 m sövény.")).toBeVisible();

  // a tárolt kép valódi JPEG, EXIF-adatok nélkül
  const img = await page.request.get(`/api/admin/foto/${saved.photos[0].id}`);
  expect(img.status()).toBe(200);
  const meta = await sharp(await img.body()).metadata();
  expect(meta.format).toBe("jpeg");
  expect(meta.exif).toBeUndefined();

  await page.getByLabel("Állapot").selectOption("CONTACTED");
  await page.getByLabel("Saját jegyzet").fill("Visszahívtam, csütörtökön megnézem.");
  await page.getByRole("button", { name: "Mentés" }).click();
  await expect(page.getByText("Mentve.")).toBeVisible();
  expect((await db.quoteRequest.findUniqueOrThrow({ where: { id: saved.id } })).status).toBe("CONTACTED");

  // törlés (GDPR): az ajánlatkérés és a fotók is eltűnnek
  await page.getByRole("checkbox", { name: /nem vonható vissza/ }).check();
  await page.getByRole("button", { name: "Végleges törlés" }).click();
  await expect(page).toHaveURL("/admin");
  expect(await db.quoteRequest.count({ where: { id: saved.id } })).toBe(0);
  expect(await db.quotePhoto.count({ where: { quoteId: saved.id } })).toBe(0);
  expect((await page.request.get(`/api/admin/foto/${saved.photos[0].id}`)).status()).toBe(404);
});

test("újratöltés után ugyanott folytatható: megmarad a lépés, a szöveg és a feltöltött fotók is", async ({ page }) => {
  const failed: string[] = [];
  page.on("response", async (r) => {
    if (r.url().includes("/api/ajanlat/foto") && r.status() >= 400) failed.push(`${r.status()} ${r.request().method()} ${await r.text().catch(() => "")}`);
  });
  await stepOne(page);
  await pick(page, "Gyenesdiás");
  await page.getByLabel(/Mit kellene elvégezni/).fill("Megmaradó szöveg");
  await page.locator("#fotok").setInputFiles(["tests/fixtures/kert-nagy.jpg", "tests/fixtures/kert-kicsi.png"]);
  const list = page.getByRole("list", { name: "Csatolt fotók" });
  await expect(list.locator("img")).toHaveCount(2);
  await expect(list.getByRole("progressbar")).toHaveCount(0, { timeout: 30_000 });
  await expect(list.getByText("Nem sikerült"), `sikertelen fotókérések: ${failed.join(" | ")}`).toHaveCount(0); // mindkét feltöltés sikeres volt

  await page.reload();
  // ugyanazon a lépésen, ugyanazokkal az adatokkal és fotókkal
  await expect(page.getByRole("heading", { name: "Meséljen a kertről" })).toBeVisible();
  await expect(page.getByLabel(/Mit kellene elvégezni/)).toHaveValue("Megmaradó szöveg");
  await expect(page.getByRole("radio", { name: "Gyenesdiás" })).toBeChecked();
  await expect(list.locator("li")).toHaveCount(2);
  await expect(list.locator("img"), `sikertelen fotókérések: ${failed.join(", ")}`).toHaveCount(2);
  expect(await list.locator("img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  // a visszaállított fotó eltávolítható, és a keret felszabadul
  await page.getByRole("button", { name: /1\. fotó eltávolítása/ }).click();
  await expect(list.locator("img")).toHaveCount(1);

  // a megmaradt fotó a beküldött kéréshez kerül
  await page.getByRole("button", { name: "Tovább", exact: true }).click();
  const name = `Reload Réka ${test.info().project.name}`;
  await page.getByLabel("Név").fill(name);
  await page.getByLabel("Telefonszám").fill("06 30 555 1234");
  await page.getByRole("checkbox", { name: /Hozzájárulok/ }).check();
  await page.getByRole("button", { name: "Ajánlatkérés elküldése" }).click();
  await expect(page.getByRole("heading", { name: "Megkaptam, köszönöm!" })).toBeVisible();
  const saved = await db.quoteRequest.findFirstOrThrow({ where: { name }, include: { photos: true } });
  expect(saved.photos).toHaveLength(1);
  // elküldés után a fotó a kitöltés azonosítójával már nem érhető el (csak az adminból)
  const after = await page.request.get(`/api/ajanlat/foto/${saved.photos[0].id}`, { headers: { "x-draft-token": saved.photos[0].draftToken } });
  expect(after.status()).toBe(404);
});

test("a kitöltés fotói idegen azonosítóval nem listázhatók és nem tölthetők le", async ({ playwright, baseURL }) => {
  const request = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${test.info().project.name === "mobile" ? 41 : 40}` } });
  const png = await sharp({ create: { width: 60, height: 60, channels: 3, background: "#2a6" } }).png().toBuffer();
  const token = `sajat-token-${test.info().project.name}-0123456789`;
  const { id } = await (await request.post("/api/ajanlat/foto", { multipart: { draftToken: token, file: { name: "a.png", mimeType: "image/png", buffer: png } } })).json();
  const own = await request.get("/api/ajanlat/foto", { headers: { "x-draft-token": token } });
  expect((await own.json()).photos.map((p: { id: string }) => p.id)).toEqual([id]);
  expect((await request.get(`/api/ajanlat/foto/${id}`, { headers: { "x-draft-token": token } })).headers()["content-type"]).toBe("image/jpeg");
  // idegen vagy hiányzó azonosító
  expect((await (await request.get("/api/ajanlat/foto", { headers: { "x-draft-token": "idegen-token-0123456789ab" } })).json()).photos).toEqual([]);
  expect((await request.get(`/api/ajanlat/foto/${id}`, { headers: { "x-draft-token": "idegen-token-0123456789ab" } })).status()).toBe(404);
  expect((await request.get(`/api/ajanlat/foto/${id}`)).status()).toBe(404);
  expect((await request.get("/api/ajanlat/foto")).status()).toBe(400);
});

test("az API a kliens megkerülésével sem fogad el hibás adatot vagy álcázott fájlt", async ({ playwright, baseURL }) => {
  // saját „kliens-IP”, hogy a többi teszt kérésfékezési keretét ne fogyassza
  const request = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${test.info().project.name === "mobile" ? 21 : 20}` } });
  const bad = await request.post("/api/ajanlat", { data: { services: [], name: "" } });
  expect(bad.status()).toBe(422);
  expect((await bad.json()).fields.services).toBeTruthy();
  expect((await request.post("/api/ajanlat", { headers: { "content-type": "application/json" }, data: Buffer.from("{nem json") })).status()).toBe(400);

  const upload = (name: string, mimeType: string, buffer: Buffer) => request.post("/api/ajanlat/foto", { multipart: { draftToken: "api-teszt-token-0123456789", file: { name, mimeType, buffer } } });
  const fake = await upload("kep.jpg", "image/jpeg", Buffer.from("<html><script>alert(1)</script></html>"));
  expect(fake.status()).toBe(400);
  expect((await fake.json()).code).toBe("bad_type");
  const corrupt = await upload("kep.jpg", "image/jpeg", Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]));
  expect((await corrupt.json()).code).toBe("corrupt");
  const big = await upload("nagy.jpg", "image/jpeg", Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(9 * 1024 * 1024)]));
  expect(big.status()).toBe(413);
  expect((await big.json()).code).toBe("too_large");
  expect((await request.post("/api/ajanlat/foto", { multipart: { draftToken: "../x", file: { name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from("x") } } })).status()).toBe(400);

  // más kitöltés fotója nem csatolható idegen tokennel
  const valid = { services: ["soveny"], frequency: "egyszeri", settlement: "Keszthely", message: "", photoIds: [], name: "", phone: "06301234567", email: "", contactPreference: "telefon", consent: true, draftToken: "api-teszt-token-0123456789" };
  const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#fff" } }).png().toBuffer();
  const mine = await (await upload("a.png", "image/png", png)).json();
  const stolen = await request.post("/api/ajanlat", { data: { ...valid, name: `Idegen Token ${test.info().project.name}`, draftToken: `masik-token-${test.info().project.name}-0123456789`, photoIds: [mine.id], elapsedMs: 5000 } });
  expect(stolen.status()).toBe(200);
  expect((await db.quoteRequest.findFirstOrThrow({ where: { name: `Idegen Token ${test.info().project.name}` }, include: { photos: true } })).photos).toHaveLength(0);
  // idegen tokennel törölni sem lehet
  await request.delete(`/api/ajanlat/foto/${mine.id}`, { headers: { "x-draft-token": "masik-token-0123456789abc" } });
  expect(await db.quotePhoto.count({ where: { id: mine.id } })).toBe(1);
});
