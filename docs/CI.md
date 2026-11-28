# Ellenőrzési folyamat – helyben, fizetős GitHub Actions nélkül

## Döntés
A repóban a GitHub Actions **számlázási korlátozás** miatt nem fut, és a projekt döntése szerint fizetős
Actions-percet nem használunk. Ezért:

- a `.github/workflows/ci.yml` **automatikus indítói ki vannak kapcsolva** (csak `workflow_dispatch` maradt, azaz
  kézzel indítható lenne – ezt NEM használjuk); a konfiguráció későbbi használatra megmarad;
- **minden fejlesztési lépés és PR-frissítés előtt** a teljes ellenőrzés helyben fut: `pnpm verify`;
- az eredményt a PR leírásában dokumentáljuk, **a pontos commitazonosítóval**;
- számlázási okból sikertelen GitHub Actions-futást **nem** kezelünk alkalmazáshibaként (lásd lent).

Fizetős GitHub-szolgáltatást nem aktiválunk, a számlázási beállításokat nem módosítjuk.

## Parancsok

| Parancs | Mit futtat | Mikor |
|---|---|---|
| `pnpm verify` | lint · típusellenőrzés · unit + integráció (valós tesztadatbázis) · éles build (`DEMO_MODE`, külön `.next-verify` könyvtár) · E2E (asztali + mobil, akadálymentesség) | **kötelező** minden PR-frissítés előtt, tiszta munkafán |
| `pnpm verify --skip-e2e` | ugyanez E2E nélkül | gyors köztes ellenőrzés |
| `pnpm verify:quick` | lint · típus · unit (adatbázis nélkül) | fejlesztés közben |
| `pnpm verify --docker` | a teljes ellenőrzés + a valódi Docker image staging-füsttesztje (`pnpm smoke:docker`, Docker démon kell) | **kötelező** a Railway-re telepítendő commiton és minden telepítési konfiguráció-változásnál. TLS-t bontó proxy mögött: `DOCKER_BUILD_CA=/út/ca.crt pnpm verify --docker` (a CA csak egy helyi alaprétegbe kerül; a Railway-image alapja a Dockerfile rögzített image-e) |

Minden lépés lefut (az első hiba után is), a kilépési kód csak akkor 0, ha minden zöld.
Jelentés: `.verify/report.md` (PR-ba másolható) és `.verify/report.json` – mindkettő gitignore-olt, hogy a jelentés
commitolása ne változtassa meg a vizsgált commitot.

**Szabály:** a jelentés csak akkor érvényes egy commitra, ha tiszta munkafán futott (a jelentés ezt kiírja), és a PR
fejcommitja megegyezik a jelentésben szereplő azonosítóval.

### Előfeltételek
PostgreSQL 16 fut, a `.env` tartalmazza a `DATABASE_URL`-t és a `TEST_DATABASE_URL`-t (lásd README). A tesztadatbázist
az integrációs és E2E tesztek maguk migrálják és seedelik. A Playwright Chromium telepítve. Az E2E saját fejlesztői
szervert indít a 3100-as porton, külön build-könyvtárral – a futó fejlesztői szervert nem zavarja.

## A sikertelen GitHub Actions-futás – számlázási ok, nem alkalmazáshiba

Az egyetlen GitHub-futás (workflow run `43738573267`, job `132886533425`, commit `5e8ff2c`) adatai a GitHub API szerint:

| Jel | Érték | Jelentés |
|---|---|---|
| `runner_id` / `runner_name` | `0` / üres | a job **nem kapott futtatógépet** |
| futásidő | 2 s (indítás → befejezés) | egyetlen lépés sem indult el |
| lépések, napló | nincsenek; a napló letöltése HTTP 404 | nem futott le kód |
| tulajdonosi megerősítés | a repó tulajdonosa megerősítette: számlázási korlátozás | |

Ugyanazon a commiton a teljes helyi ellenőrzés zöld volt. Az ilyen futás tehát **infrastrukturális (számlázási)
korlátozás**, nem tesztelési vagy alkalmazáshiba. Ha egy jövőbeli GitHub-futásnak vannak lépései és naplója, és
abban egy ellenőrzés bukik el, az már valódi hiba, amelyet ki kell vizsgálni.

## Újraengedélyezés (csak döntés után)
A `ci.yml` `on:` blokkjába vissza kell tenni a `pull_request:` és `push: { branches: [main] }` indítókat.
Privát repóban ez Actions-perceket fogyaszt.
