# Webshop-alap (általános webshop-sablon)

> **Fejlesztői kiindulócsomag – nincs élesítve.** Minden termék, márka, ár, készlet, partner és rendelés
> szintetikus DEMÓ adat. A fizetés, számlázás, e-mail és fuvar alapból mock/sandbox.

Magyar nyelvű, B2C + B2B webshop Next.js 15 + PostgreSQL alapon, admin felülettel és partnerportállal.
Bármilyen termékkörre használható kiindulópont: a demóadatok egy általános mintabolt kínálatát mutatják
(bögrék színválasztóval, illatgyertyák kiszerelés szerint, textil, konyhai tárolók, asztali lámpa, írószer, dekor).
A boltnév egyelőre helyőrző (**MINTABOLT**, `example.hu`), és egy fájlban átírható.

**Új bolt indítása ebből a sablonból:** GitHubon *Use this template* (ha a repó sablonként van jelölve), vagy klónozás
után új, saját remote. Utána a [docs/TESTRESZABAS.md](docs/TESTRESZABAS.md) lépéseit kell végigcsinálni.

**Első lépésként olvasd el: [docs/TESTRESZABAS.md](docs/TESTRESZABAS.md)**. Ez a teendőlista a saját boltodhoz:
név, színek, termékek, szállítás, jogi szövegek.

> **Külön alkalmazás ebben a repóban:** a [`szilvia-kert/`](szilvia-kert/README.md) mappa Szilvia kertészeti
> szolgáltatásainak önálló weboldala. A sablon kódját nem módosítja, attól függetlenül telepíthető.

## Mi van benne

| Terület | Útvonalak / funkciók |
|---|---|
| Webshop | `/`, `/termekek[/kategória]` (szűrés: márka, ár, készlet; rendezés; lapozás), `/termek/[slug]` (szín-/kiszerelés-változatok színmintával, képgaléria, dokumentumok, kapcsolódó termékek), `/kereses`, `/osszehasonlitas`, `/kosar`, `/penztar`, `/rendeles/[szám]` |
| Pénztár | vendég és regisztrált vásárlás, kupon, mennyiségi kedvezmény, szállítási módok irányítószám-zónával (személyes átvétel, csomagpont, futár, budapesti kiszállítás, egyedi ajánlat), 27% ÁFA tételenként |
| Ügyfélfiók | `/fiokom`: rendelések, kedvencek, címek, visszáru/reklamáció, adatexport (GDPR) |
| B2B partnerprogram | `/partnereknek` és regisztráció jóváhagyással; `/partner/*`: partneri árlista (kategória- és tételes kedvezmény), gyorsrendelés cikkszámmal, ügyintézők szerepkörrel (admin / beszerző / megtekintő), átutalás fizetési határidővel |
| Admin | `/admin/*`: dashboard (árbevétel, fedezet, tölcsér, alacsony készlet), termékek (változatok, **képfeltöltés**, dokumentumok, jellemzők, mennyiségi kedvezmény), készlet és mozgások, rendelések, visszáru, ügyfelek, partnerek, árlisták, kuponok, SEO, tartalomoldalak, szállítás, integrációk, felhasználók és szerepek, auditnapló, demó postafiók |
| Tartalom / SEO | `/utmutatok/*`, `/info/*` (ÁSZF, adatkezelés, szállítás – SABLON), `sitemap.xml`, `robots.txt`, strukturált adat |
| Integrációk | Barion (fizetés), Számlázz.hu (számla), Brevo (e-mail) adapter **kész, de kikapcsolva**; tranzakciós outbox újrapróbálással |
| Biztonság | munkatársi szerepkörök (tulajdonos, admin, értékesítő, raktáros, tartalom), opcionális kétlépcsős belépés (TOTP), rate limiting, CSP, `__Host-` süti, auditnapló, marketingállítás-szűrő („allergiamentes”, „gyógyít”, „100% biztonságos”… csak igazolással) |
| Üzemeltetés | Docker image, Railway Infrastructure as Code (`.railway/railway.ts`), staging hozzáférés-kapu (Basic Auth / Cloudflare Access), mentés és visszaállítási próba |

## Gyors indítás (helyben)

Követelmények: Node.js ≥ 20.18, pnpm 10, PostgreSQL 16.

```bash
pnpm install
```

```bash
cp .env.example .env
```

A `.env` fájlban állíts be saját, hosszú `SESSION_SECRET` és `PAYMENT_WEBHOOK_SECRET` értéket (pl. `openssl rand -hex 32`).

```bash
createuser -s -P webshop
```

```bash
createdb -O webshop webshop_dev && createdb -O webshop webshop_test
```

A `createuser` által kért jelszó a `.env.example` szerint `webshop_dev`. Ha mást adsz meg, írd át a `.env`-ben is.

```bash
pnpm db:deploy && pnpm db:seed
```

```bash
pnpm dev
```

Ezután nyisd meg: http://localhost:3000

### Demó fiókok (csak fejlesztői környezetben)

Jelszó mindegyikhez: `Demo-jelszo-2026`. Stagingben ez a jelszó szándékosan **nem** működik, ott a
`DEMO_ACCOUNT_PASSWORD` változó értéke kell.

| Fiók | Szerep |
|---|---|
| `tulajdonos@demo.webshop.test` | admin – OWNER (minden jog) |
| `admin@`, `ertekesites@`, `raktar@`, `tartalom@demo.webshop.test` | admin – ADMIN / SALES / WAREHOUSE / CONTENT |
| `vasarlo@demo.webshop.test` | lakossági vásárló (rendelések, kedvenc, reklamáció) |
| `partner@demo.webshop.test` | jóváhagyott vállalati partner (vállalati árlista: bögrék −20%, minden más −10%; 8 napos fizetési határidő) |
| `partner-beszerzo@`, `partner-megtekinto@demo.webshop.test` | ugyanazon partner BUYER / VIEWER ügyintézője |
| `intezmeny@demo.webshop.test` | másik jóváhagyott partner (intézmény) |
| `fuggo@demo.webshop.test` | jóváhagyásra váró partner |

Kuponok: `DEMO10` (10%, 10 000 Ft nettó felett, csak lakossági), `INGYENSZALLITAS` (8 000 Ft felett), `IRODA1000`
(1 000 Ft az „Iroda és hobbi” kategóriára), `LEJART`.

## Parancsok

| Parancs | Mit csinál |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | fejlesztés / éles build / éles szerver |
| **`pnpm verify`** | **teljes helyi ellenőrzés**: lint, típus, unit + integráció, éles build, E2E (Playwright), jelentéssel – minden telepítés előtt kötelező, lásd [docs/CI.md](docs/CI.md) |
| `pnpm verify:quick` | gyors ellenőrzés (lint, típus, unit) |
| `pnpm verify --docker` | + a telepítendő Docker image füsttesztje (indulási tiltások, migráció, hozzáférés-kapu, fejlécek, sütik, rate limiting) |
| `pnpm test:unit` / `pnpm test:integration` / `pnpm test:e2e` | tesztek külön-külön (az integráció a `TEST_DATABASE_URL` adatbázist migrálja és seedeli) |
| `pnpm db:deploy` / `pnpm db:seed` | migrációk / demóadatok újratöltése (a seed **töröl és újratölt**; productionben tiltott) |
| `pnpm env:check --file <fájl>` | telepítési változók ellenőrzése az indulási szabályok szerint, értékek kiírása nélkül |
| `pnpm db:backup` / `pnpm db:restore-drill` | mentés (pg_dump) / visszaállítási próba ideiglenes adatbázisba |

## Dokumentáció

- **[Testreszabás a saját boltodhoz](docs/TESTRESZABAS.md)** ← kezdd itt
- [Fejlesztési konvenciók](docs/CONVENTIONS.md) · [API](docs/API.md) · [Eseménymérés](docs/ANALYTICS.md)
- [Integrációk: Barion, Számlázz.hu, Brevo – bekapcsolás](docs/INTEGRATIONS.md)
- [Ellenőrzési folyamat (helyi verify, GitHub Actions nélkül)](docs/CI.md)
- [Railway staging telepítés lépésről lépésre](docs/RAILWAY_DEPLOYMENT_RUNBOOK.md) · [staging biztonsági lista](docs/STAGING_SECURITY_CHECKLIST.md) · [`.railway/`](.railway/README.md)
- [Élesítés előtti ellenőrzőlista](docs/PRELAUNCH_CHECKLIST.md)

## Biztonsági alapelvek röviden

- Titkok csak környezeti változóban vagy titokkezelőben, soha nem Gitben.
- Hibás telepítési konfigurációval a szerver el sem indul: gyenge titok, staging hozzáférés-védelem nélkül,
  mock fizetés élesben, demóadatbázis élesben.
- Production csak kifejezett jóváhagyással (`PRODUCTION_LAUNCH_APPROVED=true`) és jóváhagyott valódi szolgáltatóval indul.
- Az árakat mindig a szerver számolja.
- Minden admin- és partnerművelet szerveroldali jogosultság-ellenőrzéssel fut; a partneradatok cégenként elkülönülnek.
- Aláírt, idempotens fizetési visszahívás; auditnapló.
- `noindex` mindenhol, amíg `PUBLIC_INDEXING=true` nincs beállítva.

## Eredet

Ez a csomag egy korábbi webshop-platform általánosított változata. A projektspecifikus modulokat (falburkolat-tervező,
gyártás, kivitelezés) eltávolítottuk, a márkát semlegesítettük, és új, előzmény nélküli Git-tárolóként indul.
