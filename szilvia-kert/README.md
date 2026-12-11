# Silvania kert – kertészeti szolgáltatói weboldal

„Szakértelemmel, szívvel.” Kertfenntartás és kertépítés Keszthelyen és a Balaton nyugati partján.
Bemutatkozó oldal **egyetlen kapcsolati csatornával: a telefonnal**. Nincs űrlap, nincs e-mail, nincs adatbázis,
nincs admin – a megrendelő ezt kérte. Minden felhívás a `+36 30 335 2249` számra visz.

A mappa önálló projekt: a `webshop-alap` sablon többi részétől független, azon semmit nem módosít.

## Indítás helyben

```bash
pnpm install
cp .env.example .env
pnpm dev
```

A `SITE_URL` kötelező (a build enélkül szándékosan megáll).

## Hol mit kell átírni

| Mit | Hol |
| --- | --- |
| Név, szlogen, telefonszám, Facebook-cím, erősségek, cégadatok | `src/config/site.ts` |
| Szolgáltatások (csempék, leírások, GYIK) | `src/content/services.ts` |
| Települések | `src/content/areas.ts` |
| Kertészeti naptár | `src/content/calendar.ts` |
| Általános GYIK | `src/content/faq.ts` |
| Referenciafotók (egyelőre üres) | `src/content/gallery.ts` |
| Képek | `src/assets/` |

A hiányzó adatok (`null` a `site.ts`-ben) az oldalon egyszerűen nem jelennek meg; a `pnpm content:check`
kilistázza, mi hiányzik még az élesítéshez. A Facebook-link a `social.facebook` kitöltése után magától megjelenik
a láblécben és a kapcsolat oldalon.

A szövegek többes szám első személyben szólnak („megnézzük”, „dolgozunk”) – ezt teszt is ellenőrzi.
A mostani kertfotók **illusztrációk** (gépi képek), így is vannak jelölve; referenciaként nem szerepelnek.

## Parancsok

| Parancs | Mit csinál |
| --- | --- |
| `pnpm dev` | fejlesztői szerver |
| `pnpm build` / `pnpm start` | éles build és indítás |
| `pnpm check` | típusellenőrzés + lint + egységtesztek |
| `pnpm test:e2e` | böngészős tesztek az éles builden (asztali, mobil, tablet, akadálymentesség) |
| `pnpm content:check` | hiányzó üzleti adatok listája |

## Felépítés

- `src/app/(site)/` – oldalak: kezdőlap, `szolgaltatasok` (+ aloldalak), `kertepites`, `szolgaltatasi-terulet`,
  `rolunk`, `kapcsolat`, `referenciak`, `impresszum`, `adatkezeles`.
- `src/app/api/esemeny` – névtelen kattintásszámláló (csak naplósor), `src/app/api/health` – állapotjelző.
- `src/middleware.ts` – biztonsági fejlécek, opcionális jelszavas előnézet, noindex kapcsoló.
- `docs/` – döntések, élesítés, mérés.

A korábbi ajánlatkérő űrlap, fotófeltöltés és admin felület a git-előzményekből visszaállítható
(utolsó állapota: `f290405`).
