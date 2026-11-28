/**
 * SZINTETIKUS DEMÓADATOK – fejlesztői és tesztkörnyezethez.
 *
 * - Minden termék, márka, ár, készlet, partner, vásárló és rendelés KITALÁLT,
 *   `isDemo = true` jelöléssel, a nevekben "DEMÓ" / "fiktív" felirattal. A márkanevek
 *   (Minta Manufaktúra, Demó Design, Példa Műhely) nem létező gyártók.
 * - Az árak és szállítási díjak NEM valós árak (isDemo tarifa).
 * - E-mail címek a foglalt `.test` legfelső szintű domainen: kiküldés amúgy sem történik.
 * - A termékképek helyőrzők (`placeholder:#szín`) – a valódi fotókat az adminban lehet feltölteni.
 *
 * SAJÁT BOLTHOZ: ezt a fájlt nyugodtan át lehet írni a saját kínálatra, vagy élesben
 * egyszerűen nem futtatni (production adatbázisra a seed amúgy is tiltott).
 *
 * Futtatás: pnpm db:seed               (törli és újratölti a demó adatbázist)
 *           pnpm db:seed --if-empty    (csak üres adatbázisra – staging első telepítés)
 * Staging: ALLOW_DEMO_SEED=true és saját DEMO_ACCOUNT_PASSWORD kötelező; production: tiltott.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { BRAND } from "../src/config/brand";
import { DB_ENV_MARKER_KEY, demoSeedPolicy, KNOWN_DEMO_PASSWORD } from "../src/config/runtime";
import { encryptSecret } from "../src/server/auth/mfa-crypto";
import { demoMfaSecret } from "../src/server/auth/demo-mfa";

const db = new PrismaClient();
export const DEMO_PASSWORD = KNOWN_DEMO_PASSWORD; // csak fejlesztés/teszt – stagingben DEMO_ACCOUNT_PASSWORD kötelező

const SEED_COMPLETED_KEY = "deployment.demoSeedCompletedAt";

async function nonEmptyTables(): Promise<string[]> {
  const tables = await db.$queryRaw<Array<{ tablename: string }>>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const out: string[] = [];
  for (const t of tables) {
    const r = await db.$queryRawUnsafe<Array<{ n: number }>>(`SELECT 1 AS n FROM "${t.tablename.replace(/"/g, '""')}" LIMIT 1`);
    if (r.length) out.push(t.tablename);
  }
  return out;
}

async function wipe() {
  const tables = await db.$queryRaw<Array<{ tablename: string }>>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

const days = (n: number) => new Date(Date.now() + n * 86_400_000);

/**
 * Staging: a DEMÓ munkatársi fiókok második faktora a DEMO_MFA_SEED-ből (idempotens, soha nem töröl).
 * Csak demó adatosztályú adatbázison, csak `isDemo` munkatársra, és csak ahol még nincs beállítva
 * (egy kézzel beállított demó fiókot nem ír felül).
 */
async function provisionDemoMfa(): Promise<number> {
  const seed = process.env.DEMO_MFA_SEED ?? "";
  if (!seed) return 0;
  const marker = await db.setting.findUnique({ where: { key: DB_ENV_MARKER_KEY } });
  if (marker?.value !== "demo") throw new Error("A demó 2FA csak demó adatosztályú adatbázison állítható be.");
  const staff = await db.user.findMany({ where: { kind: "STAFF", isDemo: true, mfaEnabledAt: null }, select: { id: true, email: true } });
  for (const u of staff) await db.user.update({ where: { id: u.id }, data: { mfaSecretEnc: encryptSecret(demoMfaSecret(seed, u.email)), mfaEnabledAt: new Date(), mfaPendingSecretEnc: null } });
  return staff.length;
}

/**
 * Demó munkatársak 2FA-jának kikapcsolása (DEMO_MFA_MODE=off – a tulajdonos döntése: stagingben se kérjen kódot).
 * Csak demó adatosztályú adatbázison, csak a demó munkatársi fiókokra; idempotens. Valódi fiókhoz nem nyúl.
 */
async function resetDemoMfa(): Promise<number> {
  const marker = await db.setting.findUnique({ where: { key: DB_ENV_MARKER_KEY } });
  if (marker?.value !== "demo") throw new Error("A demó 2FA csak demó adatosztályú adatbázison kapcsolható ki.");
  const staff = await db.user.findMany({ where: { kind: "STAFF", isDemo: true, OR: [{ mfaEnabledAt: { not: null } }, { mfaPendingSecretEnc: { not: null } }] }, select: { id: true } });
  const ids = staff.map((u) => u.id);
  if (!ids.length) return 0;
  await db.$transaction([
    db.mfaRecoveryCode.deleteMany({ where: { userId: { in: ids } } }),
    db.user.updateMany({ where: { id: { in: ids } }, data: { mfaSecretEnc: null, mfaPendingSecretEnc: null, mfaEnabledAt: null, mfaLastStep: null } }),
  ]);
  return ids.length;
}

async function main() {
  const policy = demoSeedPolicy(process.env);
  if (!policy.allowed) throw new Error(policy.reason);
  if (process.argv.includes("--reset-demo-mfa")) {
    const n = await resetDemoMfa();
    console.log(`ℹ Demó munkatársak kétlépcsős belépése kikapcsolva: ${n} fiók (DEMO_MFA_MODE=off).`);
    return;
  }
  if (process.argv.includes("--provision-demo-mfa")) {
    const n = await provisionDemoMfa();
    console.log(`ℹ Demó munkatársak kétlépcsős belépése: ${n} fiók beállítva (a már beállítottak változatlanok).`);
    return;
  }
  const ifEmpty = process.argv.includes("--if-empty");
  if (ifEmpty) {
    // Telepítési mód (preDeploy): SOHA nem töröl. Csak teljesen üres adatbázist tölt fel;
    // kész demóadatbázisnál kihagyja; részben feltöltöttnél (pl. megszakadt korábbi seed) hibát jelez.
    const done = await db.setting.findUnique({ where: { key: SEED_COMPLETED_KEY } });
    if (done) {
      console.log("ℹ A demóadatbázis már fel van töltve – a demó seed kihagyva (--if-empty).");
      return;
    }
    const nonEmpty = await nonEmptyTables();
    if (nonEmpty.length) {
      throw new Error(`Az adatbázis nem üres, de nincs befejezett demó seed jelölő (táblák: ${nonEmpty.slice(0, 8).join(", ")}…). Automatikus törlés nincs – kézi döntés szükséges (runbook: „Részben feltöltött staging adatbázis”).`);
    }
  } else await wipe();
  const pw = await bcrypt.hash(policy.password, 10);
  // környezet-jelölő: production alkalmazás ezen az adatbázison nem indul el (src/instrumentation.ts)
  await db.setting.create({ data: { key: DB_ENV_MARKER_KEY, value: "demo", description: "Szintetikus demóadatbázis – valódi ügyféladat nem kerülhet bele." } });

  // ---------------------------------------------------------------- rendszer
  const loc = await db.stockLocation.create({ data: { code: "RAKTAR", name: "Fő raktár", isDefault: true } });
  await db.integrationConfig.createMany({
    data: [
      { category: "payment", provider: "mock", mode: "MOCK", isPrimary: true, lastStatus: "ok" },
      { category: "payment", provider: "barion", mode: "DISABLED", settings: { note: "Szerződés és sandbox kulcs szükséges" } },
      { category: "invoicing", provider: "mock", mode: "MOCK", isPrimary: true },
      { category: "invoicing", provider: "szamlazzhu", mode: "DISABLED", settings: { note: "Számla Agent kulcs szükséges" } },
      { category: "email", provider: "dev-outbox", mode: "MOCK", isPrimary: true },
      { category: "email", provider: "brevo", mode: "DISABLED", settings: { note: "Hitelesített feladó-domain szükséges" } },
      { category: "shipping", provider: "mock", mode: "MOCK", isPrimary: true },
      { category: "analytics", provider: "local-events", mode: "MOCK", isPrimary: true },
      { category: "analytics", provider: "ga4", mode: "DISABLED", settings: { note: "Measurement ID + hozzájárulás-kezelés szükséges" } },
    ],
  });

  // ---------------------------------------------------------------- felhasználók
  const staff = async (email: string, name: string, role: "OWNER" | "ADMIN" | "SALES" | "WAREHOUSE" | "CONTENT") =>
    db.user.create({ data: { email, name, passwordHash: pw, kind: "STAFF", staffRole: role, isDemo: true } });
  const owner = await staff("tulajdonos@demo.webshop.test", "Demó Tulajdonos", "OWNER");
  await staff("admin@demo.webshop.test", "Demó Adminisztrátor", "ADMIN");
  await staff("ertekesites@demo.webshop.test", "Demó Értékesítő", "SALES");
  await staff("raktar@demo.webshop.test", "Demó Raktáros", "WAREHOUSE");
  await staff("tartalom@demo.webshop.test", "Demó Tartalomszerkesztő", "CONTENT");

  const cust1 = await db.user.create({ data: { email: "vasarlo@demo.webshop.test", name: "Minta Anna (DEMÓ)", passwordHash: pw, kind: "CUSTOMER", isDemo: true, phone: "+36 30 000 0001" } });
  const cust2 = await db.user.create({ data: { email: "vasarlo2@demo.webshop.test", name: "Példa Petra (DEMÓ)", passwordHash: pw, kind: "CUSTOMER", isDemo: true } });
  await db.address.create({ data: { userId: cust1.id, name: "Minta Anna", postalCode: "1111", city: "Budapest", street: "Minta utca 1. (DEMÓ)", isDefault: true } });

  // ---------------------------------------------------------------- katalógus
  const cat = {
    mugs: await db.category.create({ data: { slug: "bogrek-es-poharak", name: "Bögrék és poharak", sortOrder: 1, description: "Kerámia és mintás bögrék, színenként választható változatokkal.", seoTitle: "Bögrék és poharak – színek és minták", seoDescription: "Kerámia bögrék több színben, mintás bögrék. Színminta minden változatnál.", seoBody: "A **kerámia bögre** mosogatógépben is tisztítható, ha a termékoldal ezt jelzi. A pontos méreteket és a gondozási útmutatót mindig a termék adatlapja adja meg." } }),
    candles: await db.category.create({ data: { slug: "gyertyak", name: "Gyertyák", sortOrder: 2, description: "Illatgyertyák több illatban és méretben.", seoTitle: "Illatgyertyák – illat és méret szerint", seoDescription: "Illatgyertyák több illatban, kis és nagy kiszerelésben." } }),
    textile: await db.category.create({ data: { slug: "textil", name: "Textil", sortOrder: 3, description: "Konyharuhák, szatyrok, lakástextil." } }),
    kitchen: await db.category.create({ data: { slug: "konyha", name: "Konyha és tárolás", sortOrder: 4, description: "Üveg tárolóedények és konyhai kiegészítők." } }),
    office: await db.category.create({ data: { slug: "iroda-es-hobbi", name: "Iroda és hobbi", sortOrder: 5, description: "Lámpák, írószerek, hobbieszközök." } }),
    deco: await db.category.create({ data: { slug: "dekor", name: "Dekor és ajándék", sortOrder: 6, description: "Matricák, apró ajándékok, dekorációk." } }),
  };

  type VariantSpec = { code: string; name: string; priceNet: number; colorHex?: string; attributes?: Record<string, string>; stock: number; compareAtNet?: number; leadTimeDays?: number; isAvailable?: boolean };
  type Variant = { id: string; sku: string; name: string; priceNet: number; productId: string };
  const costRatio = 0.55; // DEMÓ bekerülési arány – kizárólag a fedezetszámítás teszteléséhez
  const product = async (o: {
    slug: string; sku: string; name: string; categoryId: string; brand: string; short: string; description: string;
    color: string; weightGrams: number; fragile?: boolean; sellUnit?: "PIECE" | "PACK" | "SET"; unitsPerPack?: number;
    attributes?: Record<string, string | number>; status?: "ACTIVE" | "DRAFT"; sortOrder?: number; variants: VariantSpec[];
  }) => {
    const p = await db.product.create({
      data: {
        slug: o.slug, sku: o.sku, name: o.name, status: o.status ?? "ACTIVE", categoryId: o.categoryId, brand: o.brand, isDemo: true,
        shortDescription: o.short, description: o.description, weightGrams: o.weightGrams, fragile: o.fragile ?? false,
        sellUnit: o.sellUnit ?? "PIECE", unitsPerPack: o.unitsPerPack ?? 1, attributes: o.attributes, sortOrder: o.sortOrder ?? 0,
        images: { create: [{ src: `placeholder:${o.color}`, alt: `${o.name} – illusztráció (helyőrző)`, isIllustration: true }] },
      },
    });
    const vs: Variant[] = [];
    for (const [i, v] of o.variants.entries()) {
      const row = await db.productVariant.create({ data: { productId: p.id, sku: `${o.sku}-${v.code}`, name: v.name, priceNet: v.priceNet, compareAtNet: v.compareAtNet, colorHex: v.colorHex, attributes: v.attributes, leadTimeDays: v.leadTimeDays, isAvailable: v.isAvailable ?? true, isDemo: true, sortOrder: i } });
      await db.inventoryItem.create({ data: { variantId: row.id, locationId: loc.id, onHand: v.stock, reorderPoint: 5 } });
      if (v.stock > 0) await db.stockMovement.create({ data: { variantId: row.id, locationId: loc.id, type: "RECEIPT", quantity: v.stock, reference: "NYITO-DEMO", note: "Nyitókészlet (DEMÓ)", unitCostNet: Math.round(v.priceNet * costRatio) } });
      vs.push(row);
    }
    return { p, v: vs };
  };

  const DESC = "Demó termékadat a fejlesztéshez. **A méretek, az anyag és a gondozási adatok demó értékek** – a végleges adatlap a gyártói/beszállítói dokumentáció alapján készül.";
  const mug = await product({
    slug: "keramia-bogre-3dl", sku: `${BRAND.skuPrefix}-MUG`, name: "Kerámia bögre, 3 dl (DEMÓ)", categoryId: cat.mugs.id, brand: "Minta Manufaktúra (fiktív)",
    short: "Egyszínű, mázas kerámia bögre 8 színben.", description: DESC, color: "#B0172B", weightGrams: 350, sortOrder: 1,
    attributes: { Űrtartalom: "3 dl", Anyag: "kerámia (demó adat)", Mosogatógép: "demó adat – gyártói adatlap szerint" },
    variants: [
      { code: "001", name: "#001 Meggypiros", colorHex: "#B0172B", priceNet: 2_990, stock: 24 },
      { code: "002", name: "#002 Púder", colorHex: "#D9A5A0", priceNet: 2_990, stock: 31 },
      { code: "003", name: "#003 Tejfehér", colorHex: "#F3EEE8", priceNet: 2_990, stock: 18 },
      { code: "004", name: "#004 Grafit", colorHex: "#141214", priceNet: 2_990, stock: 12 },
      { code: "005", name: "#005 Szeder", colorHex: "#7A1F4B", priceNet: 2_990, stock: 3 },
      { code: "006", name: "#006 Korall", colorHex: "#EE6A55", priceNet: 2_990, stock: 9 },
      { code: "007", name: "#007 Levendula", colorHex: "#B9A6D8", priceNet: 2_990, stock: 0, leadTimeDays: 7 },
      { code: "008", name: "#008 Óceánkék", colorHex: "#1E5B8C", priceNet: 2_990, stock: 6 },
    ],
  });
  const patternMug = await product({
    slug: "mintas-bogre", sku: `${BRAND.skuPrefix}-PMUG`, name: "Mintás bögre, 2,5 dl (DEMÓ)", categoryId: cat.mugs.id, brand: "Demó Design (fiktív)",
    short: "Mintás bögre több változatban.", description: DESC, color: "#C9A227", weightGrams: 300, sortOrder: 2,
    attributes: { Űrtartalom: "2,5 dl" },
    variants: [
      { code: "GOLD", name: "Arany pöttyös", colorHex: "#C9A227", priceNet: 3_290, stock: 14 },
      { code: "SILVER", name: "Ezüst csíkos", colorHex: "#BFC3C7", priceNet: 3_290, stock: 11 },
      { code: "ROSE", name: "Rózsás", colorHex: "#D98E9B", priceNet: 3_290, compareAtNet: 3_790, stock: 7 },
      { code: "MARBLE", name: "Márványmintás", colorHex: "#9FB8D9", priceNet: 3_490, stock: 0 },
      { code: "BLACK", name: "Fekete csillagos (kifutott)", colorHex: "#2B2B30", priceNet: 3_290, stock: 0, isAvailable: false },
    ],
  });
  const candle = await product({
    slug: "illatgyertya", sku: `${BRAND.skuPrefix}-CNDL`, name: "Illatgyertya üvegben (DEMÓ)", categoryId: cat.candles.id, brand: "Példa Műhely (fiktív)",
    short: "Szójaviasz illatgyertya üvegpohárban, több illatban.", description: `${DESC}\n\nÉgő gyertyát ne hagyjon felügyelet nélkül.`, color: "#F2C6CF", weightGrams: 300, sortOrder: 1,
    attributes: { Viasz: "szójaviasz (demó adat)" },
    variants: [
      { code: "VAN-150", name: "Vanília – 150 g", colorHex: "#EDE3CF", attributes: { Kiszerelés: "150 g" }, priceNet: 4_490, stock: 20 },
      { code: "VAN-500", name: "Vanília – 500 g", colorHex: "#EDE3CF", attributes: { Kiszerelés: "500 g" }, priceNet: 11_900, stock: 8 },
      { code: "ROSE-150", name: "Rózsa – 150 g", colorHex: "#F2C6CF", attributes: { Kiszerelés: "150 g" }, priceNet: 4_490, stock: 16 },
      { code: "COT-150", name: "Pamutvirág – 150 g", colorHex: "#F4ECE4", attributes: { Kiszerelés: "150 g" }, priceNet: 4_490, stock: 4 },
    ],
  });
  const towel = await product({
    slug: "pamut-konyharuha", sku: `${BRAND.skuPrefix}-TOWEL`, name: "Pamut konyharuha (DEMÓ)", categoryId: cat.textile.id, brand: "Minta Manufaktúra (fiktív)",
    short: "Tiszta pamut konyharuha, egyesével vagy hármas csomagban.", description: DESC, color: "#E9E4DE", weightGrams: 80, sortOrder: 1,
    variants: [
      { code: "1", name: "1 db", attributes: { Kiszerelés: "1 db" }, priceNet: 2_790, stock: 40 },
      { code: "3", name: "3 db-os csomag", attributes: { Kiszerelés: "3 db" }, priceNet: 6_490, stock: 10 },
    ],
  });
  const bag = await product({
    slug: "vaszon-szatyor", sku: `${BRAND.skuPrefix}-BAG`, name: "Vászon szatyor (DEMÓ)", categoryId: cat.textile.id, brand: "Minta Manufaktúra (fiktív)",
    short: "Erős vászon bevásárlószatyor, két méretben.", description: DESC, color: "#DDE6EE", weightGrams: 150, sortOrder: 2,
    variants: [
      { code: "S", name: "Kicsi", attributes: { Méret: "35 × 40 cm" }, priceNet: 2_990, stock: 35 },
      { code: "L", name: "Nagy", attributes: { Méret: "45 × 50 cm" }, priceNet: 6_990, stock: 0, leadTimeDays: 10 },
    ],
  });
  const jar = await product({
    slug: "uveg-taroloedeny-05l", sku: `${BRAND.skuPrefix}-JAR`, name: "Üveg tárolóedény, 0,5 l (DEMÓ)", categoryId: cat.kitchen.id, brand: "Demó Design (fiktív)",
    short: "Légmentesen záródó üveg tárolóedény.", description: `${DESC}\n\nTörékeny – gondos csomagolással küldjük.`, color: "#BFD7E4", weightGrams: 520, fragile: true, sortOrder: 1,
    variants: [{ code: "500", name: "0,5 l", attributes: { Űrtartalom: "0,5 l" }, priceNet: 3_490, stock: 15 }],
  });
  const lamp = await product({
    slug: "asztali-led-lampa", sku: `${BRAND.skuPrefix}-LAMP`, name: "Asztali LED-lámpa (DEMÓ)", categoryId: cat.office.id, brand: "Példa Műhely (fiktív)",
    short: "Szabályozható fényerejű asztali lámpa.", description: "Demó termékadat. A teljesítmény és a fényáram demó érték – a gyártói adatlap és a megfelelőségi nyilatkozat szerint frissítendő.", color: "#2F2B2E", weightGrams: 900, sortOrder: 1,
    attributes: { Teljesítmény: "8 W (demó adat)", Fényerő: "3 fokozat", lengthMm: 230, widthMm: 200, thicknessMm: 110 },
    variants: [
      { code: "WHT", name: "Fehér", colorHex: "#F5F5F3", priceNet: 12_900, compareAtNet: 14_900, stock: 6 },
      { code: "PNK", name: "Púderrózsaszín", colorHex: "#E8C4C8", priceNet: 12_900, stock: 2 },
    ],
  });
  const pens = await product({
    slug: "golyostoll-10db", sku: `${BRAND.skuPrefix}-PEN`, name: "Golyóstoll, 10 db/csomag (DEMÓ)", categoryId: cat.office.id, brand: "Demó Design (fiktív)",
    short: "Kék tintás golyóstoll, tízes csomagban.", description: DESC, color: "#8C7B6B", weightGrams: 120, sellUnit: "PACK", unitsPerPack: 10, sortOrder: 2,
    variants: [{ code: "10", name: "10 db", priceNet: 1_990, stock: 50 }],
  });
  const brushes = await product({
    slug: "festoecset-keszlet-5db", sku: `${BRAND.skuPrefix}-BRUSH`, name: "Festőecset-készlet, 5 részes (DEMÓ)", categoryId: cat.office.id, brand: "Példa Műhely (fiktív)",
    short: "Hobbi- és kézműves ecsetek különböző méretben.", description: DESC, color: "#5A4636", weightGrams: 60, sellUnit: "SET", sortOrder: 3,
    variants: [{ code: "5", name: "5 részes", priceNet: 3_990, stock: 12 }],
  });
  const stickers = await product({
    slug: "matrica-csomag", sku: `${BRAND.skuPrefix}-STICK`, name: "Matricacsomag, vegyes (DEMÓ)", categoryId: cat.deco.id, brand: "Demó Design (fiktív)",
    short: "Dekor matricák vegyes mintával.", description: DESC, color: "#D8DEE6", weightGrams: 30, sortOrder: 1,
    variants: [
      { code: "CLR", name: "Átlátszó alapú", colorHex: "#E6ECF2", priceNet: 1_490, stock: 25 },
      { code: "HOLO", name: "Hologramos", colorHex: "#C7D3E8", priceNet: 1_690, stock: 9 },
    ],
  });
  await product({
    slug: "oszi-kollekcio-vazlat", sku: `${BRAND.skuPrefix}-AUTUMN`, name: "Őszi kollekció – vázlat (DEMÓ)", categoryId: cat.mugs.id, brand: "Minta Manufaktúra (fiktív)", status: "DRAFT",
    short: "Még nem publikált termék – csak az adminban látszik.", description: "Vázlat.", color: "#B5651D",
    weightGrams: 350,
    variants: [{ code: "01", name: "#101 Rozsdabarna", colorHex: "#B5651D", priceNet: 3_190, stock: 0 }],
  });

  await db.volumeTier.createMany({ data: [
    { variantId: pens.v[0].id, minQty: 5, discountPct: 5 },
    { variantId: pens.v[0].id, minQty: 10, discountPct: 10 },
  ] });
  for (const parent of [mug, patternMug]) {
    await db.productAccessory.createMany({ data: [
      { productId: parent.p.id, accessoryId: towel.p.id, role: "related" },
      { productId: parent.p.id, accessoryId: bag.p.id, role: "related" },
      { productId: parent.p.id, accessoryId: jar.p.id, role: "other" },
    ] });
  }
  await db.productAccessory.createMany({ data: [
    { productId: lamp.p.id, accessoryId: pens.p.id, role: "related" },
    { productId: lamp.p.id, accessoryId: brushes.p.id, role: "related" },
    { productId: candle.p.id, accessoryId: stickers.p.id, role: "other" },
  ] });
  await db.productDocument.createMany({ data: [
    { productId: mug.p.id, kind: "USER_GUIDE", title: "Gondozási útmutató – kerámia bögre (DEMÓ vázlat)", url: "/utmutatok/termekgondozas" },
    { productId: candle.p.id, kind: "SAFETY_SHEET", title: "Biztonsági tudnivalók – gyártói dokumentumra vár", url: null, isPublic: true },
    { productId: lamp.p.id, kind: "CERTIFICATE", title: "Megfelelőségi nyilatkozat – gyártói dokumentumra vár", url: null, isPublic: true },
  ] });

  // ---------------------------------------------------------------- B2B
  const plBusiness = await db.priceList.create({ data: { name: "Vállalati partner (DEMÓ)", defaultDiscountPct: 10, categoryDiscounts: { [cat.mugs.id]: 20 }, isDemo: true } });
  const plEdu = await db.priceList.create({ data: { name: "Intézményi partner (DEMÓ)", defaultDiscountPct: 8, isDemo: true, entries: { create: [{ variantId: candle.v[1].id, priceNet: 9_900 }] } } });
  const b1 = await db.businessAccount.create({ data: { companyName: "Demó Kereskedelmi Kft. (fiktív)", taxNumber: "12345676-2-41", type: "BUSINESS", status: "APPROVED", billingAddress: { postalCode: "1111", city: "Budapest", street: "Fiktív utca 10." }, priceListId: plBusiness.id, paymentTermsDays: 8, approvedAt: days(-30), approvedById: owner.id, isDemo: true } });
  const b2 = await db.businessAccount.create({ data: { companyName: "Demó Oktatási Központ (fiktív)", taxNumber: "87654323-1-13", type: "INSTITUTION", status: "APPROVED", billingAddress: { postalCode: "6720", city: "Szeged", street: "Fiktív tér 2." }, priceListId: plEdu.id, approvedAt: days(-12), approvedById: owner.id, isDemo: true } });
  const b3 = await db.businessAccount.create({ data: { companyName: "Demó Egyéni Vállalkozó (fiktív, jóváhagyásra vár)", taxNumber: "11223346-1-02", type: "PROFESSIONAL", status: "PENDING", billingAddress: { postalCode: "7621", city: "Pécs", street: "Fiktív út 3." }, isDemo: true } });
  const partnerUser = async (email: string, name: string, accountId: string, role: "ADMIN" | "BUYER" | "VIEWER") => {
    const u = await db.user.create({ data: { email, name, passwordHash: pw, kind: "PARTNER", isDemo: true } });
    await db.partnerMember.create({ data: { userId: u.id, businessAccountId: accountId, role } });
    return u;
  };
  const pAdmin = await partnerUser("partner@demo.webshop.test", "Demó Partner Admin", b1.id, "ADMIN");
  await partnerUser("partner-beszerzo@demo.webshop.test", "Demó Beszerző", b1.id, "BUYER");
  await partnerUser("partner-megtekinto@demo.webshop.test", "Demó Megtekintő", b1.id, "VIEWER");
  const p2 = await partnerUser("intezmeny@demo.webshop.test", "Demó Intézményi Ügyintéző", b2.id, "ADMIN");
  await partnerUser("fuggo@demo.webshop.test", "Demó Függő Partner", b3.id, "ADMIN");
  await db.partnerDocument.create({ data: { businessAccountId: b1.id, title: "Partneri együttműködési feltételek (DEMÓ sablon)", kind: "szerződés" } });

  // ---------------------------------------------------------------- kereskedelem
  await db.coupon.createMany({ data: [
    { code: "DEMO10", type: "PERCENT", value: 10, minOrderNet: 10_000, maxUses: 100, b2cOnly: true, campaign: "Demó kampány", validUntil: days(60) },
    { code: "INGYENSZALLITAS", type: "FREE_SHIPPING", value: 0, minOrderNet: 8_000, campaign: "Demó kampány" },
    { code: "LEJART", type: "PERCENT", value: 20, validUntil: days(-5), campaign: "Lejárt demó" },
    { code: "IRODA1000", type: "FIXED", value: 1000, categoryIds: [cat.office.id], campaign: "Iroda demó" },
  ] });

  const zBp = await db.shippingZone.create({ data: { code: "BUDAPEST", name: "Budapest", postalPrefixes: ["1"] } });
  await db.shippingZone.create({ data: { code: "ORSZAGOS", name: "Országos", postalPrefixes: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] } });
  await db.shippingMethod.create({ data: { code: "szemelyes-atvetel", name: "Személyes átvétel", kind: "PICKUP", description: "Előre egyeztetett időpontban (az átvételi cím rögzítésre vár).", sortOrder: 0, leadTimeText: "Értesítés után", zones: { create: [{ priceNet: 0 }] } } });
  await db.shippingMethod.create({ data: { code: "csomagpont", name: "Csomagpont / csomagautomata", kind: "PARCEL_LOCKER", carrier: "Csomagpont-szolgáltató (kiválasztásra vár)", description: "Átvétel a kiválasztott csomagponton vagy automatában. A pont kiválasztása a szolgáltató bekötése után lesz elérhető.", maxLengthMm: 600, maxWeightGrams: 10_000, sortOrder: 1, leadTimeText: "1–3 munkanap", zones: { create: [{ priceNet: 990, freeAboveNet: 15_000, isDemo: true, note: "DEMÓ tarifa – nem valós ár" }] } } });
  await db.shippingMethod.create({ data: { code: "hazhozszallitas", name: "Házhozszállítás futárral", kind: "PARCEL", carrier: "Futárszolgálat (kiválasztásra vár)", description: "Kiszállítás a megadott címre munkanapokon.", maxLengthMm: 1000, maxWeightGrams: 30_000, sortOrder: 2, leadTimeText: "1–2 munkanap", zones: { create: [{ priceNet: 1_590, freeAboveNet: 20_000, isDemo: true, note: "DEMÓ tarifa – nem valós ár" }] } } });
  await db.shippingMethod.create({ data: { code: "budapesti-kiszallitas", name: "Saját kiszállítás (Budapest)", kind: "OWN_DELIVERY", description: "Aznapi/másnapi kiszállítás Budapesten (demó szolgáltatás).", sortOrder: 3, leadTimeText: "Másnap", zones: { create: [{ zoneId: zBp.id, priceNet: 1_990, freeAboveNet: 30_000, isDemo: true, note: "DEMÓ tarifa – nem valós ár" }] } } });
  await db.shippingMethod.create({ data: { code: "egyedi-ajanlat", name: "Egyedi szállítási ajánlat kérése", kind: "CUSTOM_QUOTE", description: "Nagy (pl. céges) rendelésekhez: munkatársunk egyedi fuvardíjat ad.", sortOrder: 9 } });

  // ---------------------------------------------------------------- tartalom
  await seedContent();

  // ---------------------------------------------------------------- demó rendelések
  const productNames = Object.fromEntries((await db.product.findMany({ select: { id: true, name: true } })).map((x) => [x.id, x.name]));
  const mkOrder = async (o: { n: number; status: string; user?: string | null; business?: string | null; name: string; email: string; method: string; payment: string; lines: Array<[Variant, number, number?]>; shippingNet: number | null; daysAgo: number; customerType?: "B2C" | "B2B" }) => {
    const itemsNet = o.lines.reduce((s, [v, q, price]) => s + (price ?? v.priceNet) * q, 0);
    const vat = Math.round(itemsNet * 0.27) + (o.shippingNet ? Math.round(o.shippingNet * 0.27) : 0);
    const number = `${BRAND.documents.order}-2026-${String(o.n).padStart(5, "0")}`;
    const addr = { name: o.name, postalCode: "1111", city: "Budapest", street: "Minta utca 1. (DEMÓ)" };
    return db.order.create({
      data: {
        number, status: o.status as never, customerType: o.customerType ?? "B2C", userId: o.user, businessAccountId: o.business, email: o.email, customerName: o.name, phone: "+36 30 000 0000",
        billingAddress: addr, shippingAddress: addr,
        shippingMethodCode: o.method, shippingNet: o.shippingNet, itemsNet, vatAmount: vat, totalGross: o.shippingNet === null ? null : itemsNet + o.shippingNet + vat,
        paymentMethod: o.payment, isDemo: true, isTest: true, placedAt: days(-o.daysAgo),
        items: { create: o.lines.map(([v, q, price]) => ({ variantId: v.id, sku: v.sku, name: `${productNames[v.productId] ?? ""} – ${v.name}`, quantity: q, unitPriceNet: price ?? v.priceNet, listPriceNet: v.priceNet, vatRate: 27, lineNet: (price ?? v.priceNet) * q, unitCostNet: Math.round(v.priceNet * costRatio) })) },
        events: { create: [{ type: "status_change", message: "DEMÓ rendelés (szintetikus adat)" }] },
        payments: ["PAID", "PROCESSING", "DELIVERED", "SHIPPED"].includes(o.status) ? { create: { provider: "mock", providerRef: `MOCK-${number}`, amountGross: itemsNet + (o.shippingNet ?? 0) + vat, status: "SUCCEEDED", isTest: true } } : undefined,
      },
    });
  };
  const order1 = await mkOrder({ n: 1, status: "DELIVERED", user: cust1.id, name: "Minta Anna (DEMÓ)", email: cust1.email, method: "hazhozszallitas", payment: "mock_card", lines: [[mug.v[0], 2], [bag.v[0], 1], [towel.v[0], 1]], shippingNet: 1_590, daysAgo: 25 });
  await mkOrder({ n: 2, status: "PROCESSING", user: cust2.id, name: "Példa Petra (DEMÓ)", email: cust2.email, method: "csomagpont", payment: "mock_card", lines: [[patternMug.v[0], 1], [stickers.v[0], 2]], shippingNet: 990, daysAgo: 6 });
  await mkOrder({ n: 3, status: "AWAITING_SHIPPING_QUOTE", user: null, name: "Vendég Vásárló (DEMÓ)", email: "vendeg@demo.webshop.test", method: "egyedi-ajanlat", payment: "mock_card", lines: [[candle.v[1], 6]], shippingNet: null, daysAgo: 2 });
  await mkOrder({ n: 4, status: "AWAITING_TRANSFER", user: pAdmin.id, business: b1.id, customerType: "B2B", name: "Demó Kereskedelmi Kft.", email: pAdmin.email, method: "hazhozszallitas", payment: "bank_transfer", lines: [[mug.v[1], 10, 2_392], [mug.v[2], 10, 2_392]], shippingNet: 0, daysAgo: 3 });
  await mkOrder({ n: 5, status: "PAID", user: p2.id, business: b2.id, customerType: "B2B", name: "Demó Oktatási Központ", email: p2.email, method: "hazhozszallitas", payment: "mock_card", lines: [[candle.v[1], 4, 9_900]], shippingNet: 0, daysAgo: 9 });
  await mkOrder({ n: 6, status: "CANCELLED", user: cust1.id, name: "Minta Anna (DEMÓ)", email: cust1.email, method: "szemelyes-atvetel", payment: "mock_card", lines: [[lamp.v[0], 1]], shippingNet: 0, daysAgo: 40 });
  await db.setting.create({ data: { key: `seq:${BRAND.documents.order}:2026`, value: 6 } });
  const delivered = await db.order.findUniqueOrThrow({ where: { id: order1.id }, include: { items: true } });
  await db.returnRequest.create({ data: { number: `${BRAND.documents.rma}-2026-00001`, orderId: delivered.id, userId: cust1.id, type: "COMPLAINT", reason: "A bögre fülén repedés volt (DEMÓ reklamáció).", items: [{ orderItemId: delivered.items[0].id, quantity: 1 }] } });
  await db.setting.create({ data: { key: `seq:${BRAND.documents.rma}:2026`, value: 1 } });
  await db.invoiceReference.create({ data: { orderId: delivered.id, provider: "mock", number: `TESZT-${delivered.number}`, isTest: true } });
  await db.favorite.create({ data: { userId: cust1.id, productId: patternMug.p.id } });

  // analitika (TESZT események)
  const evs: Array<[string, number]> = [["page_view", 220], ["product_view", 140], ["add_to_cart", 32], ["begin_checkout", 18], ["purchase", 6], ["b2b_registration", 3]];
  for (const [name, count] of evs)
    await db.analyticsEvent.createMany({ data: Array.from({ length: count }, (_, i) => ({ name, sessionId: `demo-${i % 40}`, path: "/", isTest: true, params: { demo: true }, createdAt: days(-(i % 28)) })) });

  await db.auditLog.create({ data: { actorId: owner.id, action: "seed.run", entityType: "System", after: { note: "Demó adatok betöltve" } } });
  // befejezés-jelölő: a --if-empty mód ebből tudja, hogy a seed hiánytalanul lefutott
  await db.setting.create({ data: { key: SEED_COMPLETED_KEY, value: new Date().toISOString(), description: "A demó seed hiánytalanul lefutott." } });
  await provisionDemoMfa();
  console.log(policy.customPassword ? "✔ Demó adatok betöltve. Belépés: tulajdonos@demo.webshop.test / DEMO_ACCOUNT_PASSWORD" : `✔ Demó adatok betöltve. Belépés: tulajdonos@demo.webshop.test / ${DEMO_PASSWORD} (csak fejlesztői környezet!)`);
}

async function seedContent() {
  const pages: Array<{ slug: string; type: "GUIDE" | "LANDING" | "PAGE"; title: string; excerpt: string; body: string; keywords: string[]; seoDescription?: string }> = [
    {
      slug: "rendeles-menete", type: "GUIDE", title: "Így rendelhetsz – lépésről lépésre",
      excerpt: "Kosár, szállítási mód, fizetés, visszaigazolás – a rendelés menete röviden.",
      keywords: ["rendelés menete", "hogyan rendeljek", "webshop vásárlás"],
      seoDescription: "A rendelés menete: termék kiválasztása, kosár, szállítási mód, fizetés és visszaigazolás.",
      body: `## 1. Válaszd ki a terméket\n\nA termékoldalon válaszd ki a változatot (szín, méret, kiszerelés), majd tedd a kosárba.\n\n## 2. Kosár és kupon\n\nA kosárban módosíthatod a mennyiséget, és megadhatod a kuponkódot.\n\n## 3. Szállítás\n\nAdd meg az irányítószámot: a pénztár csak az elérhető szállítási módokat kínálja fel, a díjjal együtt.\n\n## 4. Fizetés és visszaigazolás\n\nA rendelésről e-mailes visszaigazolást küldünk, a státuszt a fiókodban is követheted.\n\n> Ez egy demó útmutató – a saját bolt folyamatához igazítandó.`,
    },
    {
      slug: "termekgondozas", type: "GUIDE", title: "Termékgondozás: így marad szép sokáig",
      excerpt: "Általános gondozási tanácsok kerámiához, textilhez és üveghez.",
      keywords: ["termékgondozás", "kerámia bögre mosogatógép", "textil mosás"],
      body: `## Kerámia\n\nA mosogatógépes tisztíthatóságot mindig a termék adatlapja jelzi. A hirtelen hőmérséklet-változás repedést okozhat.\n\n## Textil\n\nA mosási hőfokot a varrott címke adja meg; az első mosásnál a színes darabokat külön mosd.\n\n## Üveg\n\nA tárolóedény tömítését kézzel tisztítsd, és tárolás előtt hagyd megszáradni.\n\n> Általános tájékoztató – mindig a termék saját gondozási útmutatója az irányadó.`,
    },
    {
      slug: "ajandekotletek", type: "GUIDE", title: "Ajándékötletek minden alkalomra",
      excerpt: "Apró figyelmességek és nagyobb meglepetések – válogatás a kínálatból.",
      keywords: ["ajándékötletek", "ajándék", "születésnapi ajándék"],
      body: `## Apró figyelmesség\n\nEgy mintás bögre vagy egy matricacsomag kis ajándéknak is jó.\n\n## Otthonra\n\nIllatgyertya és pamut konyharuha – praktikus és hangulatos.\n\n## Irodába\n\nAsztali LED-lámpa vagy írószer-készlet a munkahelyi ajándékozáshoz.`,
    },
    { slug: "aszf", type: "PAGE", title: "Általános Szerződési Feltételek (SABLON)", excerpt: "Jogi felülvizsgálatra váró sablon.", keywords: [], body: "**Ez egy fejlesztői sablon, nem hatályos ÁSZF.** Az éles indulás előtt jogász által elkészítendő (fogyasztói elállás és kivételei, szavatosság, jótállás, szállítás, panaszkezelés)." },
    { slug: "adatkezelesi-tajekoztato", type: "PAGE", title: "Adatkezelési tájékoztató (SABLON)", excerpt: "GDPR-tájékoztató sablon.", keywords: [], body: "**Fejlesztői sablon.** Éles indulás előtt rögzítendő: adatkezelő adatai, célok és jogalapok (rendelés, regisztráció, partnerfiók, hírlevél), megőrzési idők, adatfeldolgozók (fizetés, számlázás, szállítás, e-mail, analitika), érintetti jogok." },
    { slug: "szallitasi-informaciok", type: "PAGE", title: "Szállítási információk", excerpt: "Csomagpont, házhozszállítás, személyes átvétel.", keywords: ["szállítás", "csomagpont"], body: "Rendelését csomagpontra/csomagautomatába, futárral házhoz, Budapesten saját kiszállítással vagy személyes átvétellel kaphatja meg. **A feltüntetett díjak demó értékek.** Nagyobb (pl. céges) rendeléseknél egyedi fuvardíjat adunk – fizetni csak a végösszeg elfogadása után kell." },
  ];
  for (const p of pages) await db.contentPage.create({ data: { ...p, isPublished: true, publishedAt: new Date(), authorName: `${BRAND.name} szerkesztőség (DEMÓ)` } });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
