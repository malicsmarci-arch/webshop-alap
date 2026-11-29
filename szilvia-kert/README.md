# Szilvia kertje – kertészeti szolgáltatói weboldal

Kertgondozás Keszthelyen és a Balaton nyugati térségében. Ügyfélszerző weboldal háromlépéses, fotófeltöltős
ajánlatkérővel és egy egyszerű postafiókkal (`/admin`), ahová a kérések beérkeznek.

> **Állapot:** a kód kész és tesztelt; az élesítéshez Szilviától még üzleti adatok kellenek.
> A pontos lista: `pnpm content:check`. Kitalált adat (telefonszám, referencia, életrajz) sehol nincs az oldalon.

Ez a mappa önálló alkalmazás: a `webshop-alap` sablon mellett él, attól függetlenül telepíthető.
Hogy miért nem a webshopra épül, és mit vett át belőle: [docs/DONTESEK.md](docs/DONTESEK.md).

## Indítás helyben

Kell hozzá: Node.js ≥ 20.18, pnpm 10, PostgreSQL 16.

```bash
pnpm install
```

```bash
cp .env.example .env
```

```bash
createuser -P szilvia && createdb -O szilvia szilvia_kert && createdb -O szilvia szilvia_kert_test
```

```bash
pnpm db:deploy && pnpm dev
```

Ezután: http://localhost:3000 – az ajánlatkérések postafiókja: http://localhost:3000/admin (jelszó: `ADMIN_PASSWORD`).

## Hol mit kell átírni

| Mit | Hol |
|---|---|
| Név, telefonszám, e-mail, bemutatkozás, portré, jogi adatok | `src/config/site.ts` |
| Szolgáltatások szövege, SEO-címek, gyakori kérdések | `src/content/services.ts`, `src/content/faq.ts` |
| Települések (új település = egy új elem, a térképre is felkerül) | `src/content/areas.ts` |
| Havi teendők a kerti naptárban | `src/content/calendar.ts` |
| Referenciafotók (előtte–utána is) | `src/content/gallery.ts` + képek a `public/referenciak/` mappába |
| Színek, betűk | `src/app/globals.css` (`@theme`) |

## Parancsok

| Parancs | Mit csinál |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | fejlesztés / éles build / éles szerver |
| `pnpm check` | típusellenőrzés + lint + unit tesztek |
| `pnpm test:e2e` | böngészős tesztek **éles builden** (asztali, tablet, mobil): oldalak, SEO, űrlap, fotófeltöltés, admin, biztonság, akadálymentesség |
| `pnpm content:check` | mi hiányzik még az üzleti adatokból az élesítéshez |
| `pnpm admin:hash` | admin jelszó kivonatolása az `ADMIN_PASSWORD_HASH` változóhoz |

## Felépítés

```
src/config/site.ts      a vállalkozás adatai egy helyen
src/content/            szolgáltatások, települések, naptár, GYIK, galéria (a szöveg nem a komponensekben él)
src/lib/quote.ts        az ajánlatkérés szabályai – ugyanazt a sémát használja az űrlap és az API
src/components/quote/   háromlépéses űrlap + fotófeltöltő
src/server/             adatbázis, képfeldolgozás, tárolás, e-mail, kérésfékezés, admin-belépés
src/app/(site)/         nyilvános oldalak      src/app/admin/  postafiók      src/app/api/  végpontok
```

Dokumentáció: [tervezési és technikai döntések](docs/DONTESEK.md) · [élesítés lépésről lépésre](docs/ELESITES.md) · [mérési terv](docs/MERES.md)
