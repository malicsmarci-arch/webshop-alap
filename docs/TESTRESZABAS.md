# Testreszabás a saját boltodhoz

Ez a lista abban a sorrendben halad, ahogy érdemes átalakítani a csomagot. Minden lépés után futtasd:

```bash
pnpm verify:quick
```

Commit előtt pedig a teljes ellenőrzést:

```bash
pnpm verify
```

## 1. Név, domain, szlogenek, cégadatok – `src/config/brand.ts`

Minden márkafüggő szöveg innen jön: a fejléc, a lábléc, az e-mailek, a SEO-címek, a manifest és az OG-kép is.

| Mező | Mire való |
|---|---|
| `NAME`, `DOMAIN` | boltnév és domain. Környezeti változóval is felülírható: `NEXT_PUBLIC_BRAND_NAME`, `NEXT_PUBLIC_BRAND_DOMAIN` |
| `DIVISIONS.shop` / `DIVISIONS.pro` | a webshop és a partnerprogram címkéje, szlogenje, leírása és akcentusszíne |
| `tagline`, `taglineShort`, `shortDescription` | kezdőlap-cím, meta leírás |
| `legalName`, `contact` | cégnév és nyilvános elérhetőség – csak valós adat kerülhet ide (lábléc, számla, ÁSZF) |
| `email.from`, `email.replyTo` | feladó és válaszcím (élesben a hitelesített domainről) |
| `documents` | bizonylat-előtagok (`WEB-2026-00001`, `RMA-…`) |
| `skuPrefix` | saját cikkszám-előtag (2–4 nagybetű) |
| `storagePrefix` | süti-/tárolókulcs előtag. Élesítés után már ne változtasd, mert a belépett felhasználók kijelentkeznének |
| `theme` | színek e-mailhez, OG-képhez és theme-colorhoz |

> A `src/config/brand.test.ts` ellenőrzi, hogy a boltnév sehol máshol ne legyen beégetve. Ha egy fájlban mégis
> szerepelne, a `BRAND.name`-et használd helyette.

## 2. Színek és betűtípusok – `src/app/globals.css`

A designrendszer tokenjei a fájl elején vannak (`--color-*`, `--radius-*`, betűtípusok). Az akcentusszín
(`--color-bronze`, alapból mély kékeszöld `#2f5d62`) egyezzen a `brand.ts` `theme.bronze` és `DIVISIONS.shop.accent` értékével.
Szövegszínnél tartsd meg a legalább 4,5:1 kontrasztot: az akadálymentességi teszt (`tests/e2e/a11y.spec.ts`) ezt ellenőrzi.

Betűtípus csere: `package.json` → `@fontsource-variable/*` csomagok, és a `src/app/layout.tsx` importjai.

## 3. Logó és ikon

- A szöveges logó a boltnévből készül: `src/components/brand/logo.tsx`, `src/components/brand/svg.ts`.
  Saját, rajzolt logóhoz az SVG-t írd a `svg.ts`-be, vagy cseréld a `Logo` komponens tartalmát.
- Böngészőikon: `src/app/icon.svg`. Megosztási kép: `src/app/opengraph-image.tsx` (automatikusan generált PNG).

## 4. Termékek, kategóriák, képek

Két út van:

**a) Admin felületen (ajánlott, élesben ez az egyetlen):** *Admin › Termékek*
- termék: név, márka, kategória, kiszerelés (darab / csomag / szett), leírás, jellemzők (kulcs–érték), SEO;
- változatok: szín (színkód a színmintához, pl. `#B0172B`), kiszerelés, ár, áthúzott ár (csak valós akciónál), átfutási idő, elérhetőség;
- **Képek:** feltöltés (JPEG/PNG/WebP, max 10 MB, automatikusan WebP-re alakítva, EXIF törölve), alt szöveg, sorrend;
  amíg nincs kép, színes helyőrző jelenik meg a termék monogramjával;
- dokumentumok: biztonsági adatlap, használati útmutató, tanúsítvány;
- szállítás: tömeg (eladási egységenként), törékeny jelölés;
- kapcsolódó termékek (pl. bögréhez konyharuha, szatyor);
- mennyiségi kedvezmény (pl. 10 db-tól −10%).

Kategóriák: jelenleg a seedben és adatbázisban kezeltek (admin felület nincs hozzájuk). Új kategóriát a seedben
vagy egy kis migrációs/SQL lépéssel lehet felvenni.

**b) Demóadat átírásával – `prisma/seed.ts`:** fejlesztéshez és bemutatóhoz. A seed **mindent töröl és újratölt**:

```bash
pnpm db:seed
```

Productionben tiltott. A `product({...})` segédfüggvénnyel egy hívás egy termék a változataival, készletével és helyőrző képével.

> **Marketingszövegek:** az állításszűrő (`src/domain/catalog/claims.ts`) nem engedi menteni igazolás
> nélkül például ezeket: „allergiamentes”, „gyógyít”, „100% biztonságos”, „klinikailag igazolt”, „vegán”,
> „kegyetlenségmentes”. A lista bővíthető. A szűrő termékszövegre, jellemzőkre és tartalomoldalra is vonatkozik.

## 5. Szállítás – *Admin › Szállítás és beállítások*

A demóban szereplő módok:
- személyes átvétel;
- csomagpont / automata (max. 10 kg, 60 cm);
- futár (max. 30 kg);
- budapesti saját kiszállítás (csak `1xxx` irányítószám);
- egyedi ajánlat.

**Minden díj demó érték** (`isDemo` jelölésű tarifa), cseréld a szerződéses árakra.

- Zóna = irányítószám-előtagok listája (pl. Budapest: `1`). A legpontosabb előtag nyer.
- Tarifa nélküli mód „egyedi fuvardíj” állapotba kerül: a rendszer díjat sosem talál ki.
- Ingyenes szállítás: tarifánként `freeAboveNet` (nettó küszöb).
- **Csomagpont-választó (térkép / lista) még nincs bekötve**: a szolgáltató (Foxpost, Packeta, GLS stb.) kiválasztása után
  új `CarrierProvider` adapter és pénztár-mező kell hozzá (`src/integrations/carriers`).

Az aznapi feladási határidő és az ügyfélszolgálati e-mail az *Általános* fülön állítható.

## 6. Tartalom és jogi szövegek – *Admin › Tartalomkezelés*

Az ÁSZF, az adatkezelési tájékoztató és a szállítási információk **SABLONOK**. Élesítés előtt jogásszal kell
elkészíteni őket. Figyelj a termékkörödre vonatkozó elállási kivételekre (pl. felbontott higiéniai termék, méretre készült termék). Az útmutatók (`/utmutatok/*`)
Markdownban szerkeszthetők, SEO-mezőkkel.

## 7. Partnerprogram (B2B)

- Partnertípusok: cég, szakmai felhasználó / egyéni vállalkozó, intézmény, viszonteladó, egyéb (`src/domain/partner/labels.ts` és a `PartnerType` enum a sémában – átnevezésükhöz migráció kell).
- Árlisták: *Admin › Partneri árlisták* – alapkedvezmény, kategória-kedvezmény, tételes ár; a partnerhez rendelve.
- A regisztrációt munkatárs hagyja jóvá; addig a partner lakossági árat lát.

## 8. Munkatársak és jogosultságok

- Szerepkörök: tulajdonos, admin, értékesítő, raktáros, tartalomszerkesztő. Jogosultság-mátrix: `src/domain/auth/permissions.ts`.
- **Első valódi tulajdonos** (éles vagy üres adatbázison, seed nélkül):

  ```bash
  printf '%s' "$JELSZO" | pnpm owner:create --email te@boltod.hu --name "Teljes Név"
  ```

  A jelszót a szabványos bemenetről olvassa. Ha már van aktív, nem demó tulajdonos, nem hoz létre újat.
  A többi munkatársat az adminban kell felvenni (*Felhasználók és szerepek*).
- A kétlépcsős belépés (TOTP) önkéntes (*Admin › Biztonság*). `STAFF_MFA_REQUIRED=true` mellett telepített környezetben kötelező.

## 9. Fizetés, számlázás, e-mail

Az adapterek elkészültek, de ki vannak kapcsolva:
- Barion: `src/integrations/payment/barion.ts`;
- Számlázz.hu: `src/integrations/invoicing/szamlazzhu.ts`;
- Brevo: `src/integrations/email/brevo.ts`.

Bekapcsolás: [INTEGRATIONS.md](INTEGRATIONS.md). Sorrendben:
1. szerződés és sandbox fiók;
2. sandbox-próba;
3. kulcs titokkezelőben (soha nem Gitben);
4. production indulás csak a `LIVE_PROVIDERS` listába felvett, jóváhagyott szolgáltatóval.

## 10. Telepítés

- Helyben: [README](../README.md) „Gyors indítás”.
- Staging (Railway, hozzáférés-védett): [RAILWAY_DEPLOYMENT_RUNBOOK.md](RAILWAY_DEPLOYMENT_RUNBOOK.md).
  A projekt neve a `.railway/railway.ts`-ben `webshop`; a domain a `.env.staging.example` és a runbook szerint állítandó.
- Élesítés: [PRELAUNCH_CHECKLIST.md](PRELAUNCH_CHECKLIST.md). A termékkörre vonatkozó külön szabályokat (pl. kozmetikum,
  élelmiszer, elektronika, játék) a forgalmazói kötelezettségekkel együtt itt kell ellenőrizni.

## Mi nincs még benne (ötletek a folytatáshoz)

- Csomagpont-választó és fuvarozói címkenyomtatás.
- Kategóriák szerkesztése az adminban.
- Hírlevél-feliratkozás és Brevo-lista szinkron.
- Termékértékelések (csak valós vásárlótól, moderálással).
- Többnyelvűség (az `i18n` mezők a sémában előkészítve).
