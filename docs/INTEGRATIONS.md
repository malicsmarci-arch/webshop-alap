# Integrációk

Minden külső rendszer **interfész + mock implementáció** párosként készült. Fejlesztésben csak mock fut;
valódi szolgáltató csak érvényes szerződés, hitelesítés és kifejezett jóváhagyás után kapcsolható be.
Az adminban (`/admin/integraciok`) a `LIVE` mód szerveroldalon zárolva van.

| Kategória | Interfész | Aktív (dev) | Később | Állapot |
|---|---|---|---|---|
| Fizetés | `src/integrations/payment/types.ts` `PaymentProvider` | `mock` – saját teszt fizetési oldal, HMAC-aláírt webhook | **Barion adapter kész** (`barion.ts`) | mock élesítve; Barion hamis szerverrel tesztelt, **kikapcsolva** |
| Számlázás | `src/integrations/invoicing` `InvoicingProvider` | `mock` – `TESZT-` sorszám | **Számlázz.hu Számla Agent adapter kész** (`szamlazzhu.ts`) | mock élesítve; Számlázz.hu hamis szerverrel tesztelt, **kikapcsolva** |
| E-mail | `src/integrations/email` `EmailProvider` | `dev-outbox` – DB-be rögzít, **nem küld** | **Brevo adapter kész** (`brevo.ts`) | dev-outbox élesítve; Brevo hamis szerverrel tesztelt, **kikapcsolva** |
| Fuvar | `src/integrations/carriers` `CarrierProvider` | `mock` – `TESZT-` követőszám | GLS, MPL, Foxpost, Packeta (csomagpont-választóval) | mock |
| Analitika | `/api/analytics` + `track()` | első feles eseménynapló | GA4, Google Ads, Merchant Center, Search Console | helyi napló működik |

## Bekapcsolás lépései (később)

1. Szerződés / sandbox hozzáférés, hivatalos dokumentáció áttekintése.
2. Kulcs beállítása **környezeti változóban / titokkezelőben** (soha nem kódban vagy DB-ben).
3. Adapter implementálása az interfész szerint + szerződéses tesztek (mockolt HTTP).
4. `IntegrationConfig` mód: `SANDBOX` → tesztelés → írásos jóváhagyás → `LIVE` (a zárolás feloldása kódváltoztatással, review-val).

## Valódi szolgáltatói adapterek: Barion, Számlázz.hu, Brevo (2026-11-22)

Az adapterek elkészültek, de **egyik sincs bekapcsolva**: a staging továbbra is mock/dev-outbox,
a `LIVE_PROVIDERS` lista üres, a production nem indul. Tesztelésük hamis szolgáltatói szerverekkel
történt (`tests/fakes/providers.ts`, `tests/integration/provider-adapters.test.ts`, 11 teszt; tiszta függvények:
`src/integrations/providers.test.ts`), valódi kulcs és hálózat nélkül.

**Bekapcsolási szabályok** (`src/integrations/provider-endpoints.ts`, fail closed):

| Környezet | Mit enged |
|---|---|
| development / test | csak kifejezetten megadott végpont: helyi hamis szerver (loopback) vagy hivatalos sandbox (`https://api.test.barion.com`; Brevo: `api.brevo.com` **kötelező `X-Sib-Sandbox: drop`** fejléccel = nem kézbesít). Számlázz.hu-nak nincs sandboxa → fejlesztésből csak hamis szerver. |
| staging | semmit – csak mock (a telepítési ellenőrzés és az adapter is megtagadja). |
| production | csak a hivatalos éles végpont, csak ha a szolgáltató a `LIVE_PROVIDERS`-ben van **és** `PRODUCTION_LAUNCH_APPROVED=true`; végpont-felülírás (`*_API_BASE`) tilos; a kötelező kulcsok hiánya indulási hiba. |

**Barion** (Smart Gateway API v2): `Payment/Start` (Immediate, vendégfizetés, HUF egész összeg, egyedi
`PaymentRequestId` kísérletenként), átirányítás csak a Barion fizetőoldalára. A visszahívás
(`POST /api/payments/webhook/barion`) **aláíratlan**, ezért: ismeretlen azonosítóra 404 és nincs kimenő hívás;
ismertre `GetPaymentState` a saját POSKey-jel; a jelentett összeg/pénznem a rögzítetthez hasonlítva
(eltérés → nem lesz fizetett, kézi egyeztetés); átmeneti hibánál 502 (a Barion újrapróbál). Visszatéréskor a
rendelésoldal is lekérdez (`paymentId`), az ütemezett futtató pedig 5 perc után pótolja az elmaradt visszahívást.

**Számlázz.hu Számla Agent** (XML, válaszverzió 2): a meglévő `issueKey` egyedi index mellett kiállítás
előtt **rendelésszám alapján lekérdez** – ha van számla, azt rögzíti. Bizonytalan kimenet (időtúllépés, hálózati
hiba, 5xx) esetén `invoice_uncertain` rendelésesemény keletkezik; ezután új számla csak akkor készül, ha a
lekérdezés **biztosan** „nincs ilyen számla” választ ad (`SZAMLAZZ_NOT_FOUND_CODES` – a valódi hibakódot a teszt-fiókos
próbán kell rögzíteni; üresen a rendszer inkább vár és kézi ellenőrzést kér, mint hogy duplikáljon).
Egyértelmű elutasítás (hibakód) = nem készült számla → újrapróbálható.

**Brevo** (`POST /v3/smtp/email`, `api-key` fejléc): `IdempotencyKey` = outbox-feladat kulcsa (újraküldésnél
nincs második levél), nem éles módban mindig `X-Sib-Sandbox: drop`, a `messageId` az `OutboundEmail.externalId`-ba
kerül (bővítő migráció `20261122150000_email_provider_ref`).

**Beállítások** (titkok csak a platform titokkezelőjében, soha nem a repóban/chatben):
`BARION_POS_KEY`, `BARION_PAYEE` (a bolt Barion-tárcájának e-mail címe), `SZAMLAZZ_AGENT_KEY`,
`SZAMLAZZ_INVOICE_PREFIX` (opcionális), `SZAMLAZZ_E_INVOICE` (alapból `true`), `SZAMLAZZ_NOT_FOUND_CODES`,
`BREVO_API_KEY`, `EMAIL_FROM` („Bolt <rendeles@domain>” – a Brevóban hitelesített feladó), `EMAIL_REPLY_TO` (opcionális).
Megjegyzés: a Barion POSKey a kérés törzsében, a Számlázz.hu Agent-kulcs az XML-ben utazik – ezeket a Railway
lezárt (sealed) változójaként kell megadni; a Brevo kulcsa fejlécben megy.

**A forrás ellenőrzése**: a szolgáltatók dokumentációs oldalai ebből a környezetből nem voltak elérhetők; a
mezőneveket, végpontokat és az XML-elemsorrendet a szolgáltatók npm-en közzétett klienseiből ellenőriztük
(`szamlazz.js` 9.2.0, `node-barion` 4.0.0, `@getbrevo/brevo` 6.2.0 – csak olvasva, függőségként nem kerültek be).
A válaszok szerkezetét (pl. Számlázz.hu lekérdezés `totalossz/brutto`, Barion `GetPaymentState` mezői) a
**sandbox-próbán kell megerősíteni** – lásd a teendőket.

**Teendők élesítés előtt** (mind külön jóváhagyással):
1. Barion teszt-fiók + teszt-POS → sandbox-próba (`BARION_API_BASE=https://api.test.barion.com`), a staging
   kapuja alól a `/api/payments/webhook/barion` kivétele (most nincs kivéve, mert a staging Barionja ki van kapcsolva).
2. Számlázz.hu: teszt-fiókos próba (NAV-adatszolgáltatás nélküli fiók vagy egyeztetés), a „nincs ilyen számla”
   hibakód rögzítése, könyvelővel a számlaképek (ÁFA, kedvezmény-sor, szállítás, adóalany) jóváhagyása.
3. Brevo: domain-hitelesítés (SPF/DKIM/DMARC – DNS-módosítás, külön jóváhagyással), feladó-cím.
4. Szerződések (Barion, Számlázz.hu, Brevo) – fizetős csomag/díj csak a tulajdonos döntése.
5. A szolgáltató felvétele a `LIVE_PROVIDERS` listába – kódmódosítás, review-val.
