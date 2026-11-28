# Railway staging – telepítési runbook

> **Az 1. fázis végrehajtva (2026-11-15/16)** – tényleges eredmények és tapasztalatok: [STAGING_LIVE_REPORT.md](STAGING_LIVE_REPORT.md).
> Az első telepítés tapasztalatai a lépésekbe beépítve:
> - a Railway buildere csak cache mountot enged;
> - a Postgres a Railway sablonjából PostgreSQL 18-cal jön létre;
> - a régióazonosító `ams`;
> - a titkok értéke `railway variable set KEY --stdin --skip-deploys` paranccsal kerül be (az első apply sealed helyőrzőt hoz létre).
> A Railway projekt, környezet, szolgáltatás, adatbázis, bucket és nyilvános URL létrehozása, a DNS-módosítás és a
> Cloudflare Access bekapcsolása **mind a tulajdonos külön jóváhagyásához kötött**.
> Konfiguráció: **`.railway/railway.ts`** (Railway Infrastructure as Code). A `railway.json` megszűnt.
> Források: docs.railway.com (2026-11-15). ⚠️ = élőben első alkalommal ellenőrizendő viselkedés.

## 0. Előfeltételek (helyben, a telepítendő commiton)

A munkafa tiszta kell legyen (üres kimenet):

```bash
git status --porcelain
```

Lint, típus, unit + integráció (benne az IaC és a migrációs próbák), éles build, a production image füsttesztje és az E2E:

```bash
pnpm verify --docker
```

A `.verify/report.md` a commitazonosítóval kerüljön a PR-ba. Railway CLI (az IaC-hez legalább 5.42.1 kell, ezt a
`railway` SDK követeli meg; rögzített verzió):

```bash
npm install -g @railway/cli@5.74.0
```

```bash
railway --version
```

## 1. Jóváhagyandó döntések

| # | Döntés | Javaslat |
|---|---|---|
| D1 | Railway előfizetés | **Hobby** (5 USD/hó, benne 5 USD használat) |
| D2 | Projektstruktúra | egy projekt `webshop`, környezetek `staging` és később `production` (architektúra 4. fejezet) |
| D3 | Régió | EU West Metal (`europe-west4-drams3a`), bucket `ams` |
| D4 | 1. fázis hozzáférés | Basic Auth, **első körben egyetlen tesztelő**; a Railway által generált HTTPS-cím (`*.up.railway.app`) – ez a kanonikus `APP_URL` is (`RAILWAY_PUBLIC_DOMAIN`-ből, külön beállítás nélkül) |
| D5 | 2. fázis | a `example.hu` delegálása után: `staging.example.hu` + Cloudflare Access |
| D6 | Tesztelő | első körben **egy** felhasználónév (pl. `tesztelo1`); a jelszó átadása jelszókezelőn át |
| D7a | Alvó mód | a staging web **Serverless** módban fut, mert a hard limit workspace-szintű és más projektekre is hat (költségdokumentum 3.1). Ébredéskor az első kérés lassú, akár 502 is lehet. |
| D7 | Költségkorlát | e-mail riasztás 6 USD, hard limit 10 USD; a Railway Agent nem használt, a korlátja a legkisebb értéken |
| D8 | Automatikus deploy | **tiltva**: nincs GitHub-forrás, telepítés `railway up`-pal (10. fejezet: későbbi engedélyezés) |

## 2. Projekt és környezet létrehozása (jóváhagyás után)

1. **Előfizetés:** Hobby (kártya szükséges). Workspace → Usage:
   - Compute: e-mail riasztás **6 USD**, hard limit **10 USD** (ennél kisebb hard limit nem állítható).
   - Agent: a legkisebb megengedett limit. A Railway Agentet nem használjuk.
2. **Projekt:** Dashboard → New Project → *Empty Project* → név: `webshop`.
   - Minden új projekt `production` környezettel indul ([environments](https://docs.railway.com/environments)).
   - Ebbe **semmit nem telepítünk**: üres marad, a későbbi production számára.
3. **Staging környezet:** Settings → Environments → **New Environment → Empty Environment** → név: `staging`.
   - Ne duplikálással hozza létre.
4. **Összekapcsolás helyben** a repó gyökerében:

   ```bash
   railway login
   ```

   ```bash
   railway link
   ```

   A `link` során válassza ki: projekt `webshop`, környezet **`staging`**.

## 3. Infrastruktúra az IaC-ből

1. **Terv (csak olvas):**

   ```bash
   railway config plan
   ```

   Elvárt: `Environment staging`, létrehozás:
   - `service web`, `database Postgres`, `bucket uploads`;
   - a web build- és deploy-beállításai, valamint a változók. A titkos változók értéke `«hidden»`, illetve `preserve`.

   **Törlés nem szerepelhet benne** ⚠️. Ha a plan hibát ad (pl. `preserve()` még nem létező változóra), ne alkalmazza: lásd a 3.4 pontot.
2. **Alkalmazás:**

   ```bash
   railway config apply
   ```

   A pontos változáslistát a CLI megerősítés előtt kiírja. Törléshez nem interaktív módban külön `--confirm-destructive` kell, ilyet nem használunk.
   Az apply **nem** telepít kódot, mert a webnek nincs forrása ⚠️.
3. **Titkok (sealed)** – web → Variables, **egyenként**. A sealed értéket a Raw Editor nem tudja beállítani.
   Hozza létre a változót, majd a 3 pont menüben válassza a **Seal** lehetőséget:

   | Változó | Érték |
   |---|---|
   | `SESSION_SECRET` | `openssl rand -hex 32` |
   | `PAYMENT_WEBHOOK_SECRET` | `openssl rand -hex 32` (eltérő) |
   | `STAGING_BASIC_AUTH` | `anna:<jelszó>,bela:<jelszó>`; jelszó: `openssl rand -base64 24 \| tr -d '/+=,'` |
   | `DEMO_ACCOUNT_PASSWORD` | `openssl rand -base64 18` |

4. **Ha a plan nem fogadja el a még nem létező `preserve()` változót** ⚠️: először csak az IaC-ben a négy titkot
   ideiglenesen hagyja ki. **Ezt NE commitolja; a `.railway/railway.ts` maradjon a forrás.** Ezután:
   1. apply;
   2. a titkok beállítása és sealelése;
   3. a fájl visszaállítása;
   4. újabb `railway config plan`: ekkor „already up to date” várható.
5. **Ellenőrzés:**

   ```bash
   railway config plan --detailed-exit-code
   ```

   0-s kilépés = nincs eltérés. A `pnpm env:check --file <fájl>` paranccsal a változók
   (Variables → Raw Editor, a sealed titkok helyén próbaértékkel, **repón kívüli** ideiglenes fájlban)
   a szerver indulási szabályai szerint is ellenőrizhetők.

## 4. Első telepítés – kézi, ellenőrzött commitról

### 4.1 Sorrend (fontos)

Az 1. fázisban **nincs `APP_URL`**: az alkalmazás a Railway által generált HTTPS-domaint használja kanonikus címként.
A Railway ezt a `RAILWAY_PUBLIC_DOMAIN` változóban adja át, amint a szolgáltatásnak van generált domainje.
Generált domain nélkül a staging **szándékosan nem indul el** („Nincs alkalmazáscím”). Ezért a domaint az első
`railway up` **előtt** kell létrehozni:

1. a 3. fejezet: IaC apply és a sealed titkok;
2. **publikus cím** (külön jóváhagyás – nyilvános URL keletkezik): web → Settings → Networking → *Generate Domain*.
   Kód még nem fut rajta: amíg nincs telepítés, a cím nem szolgál ki semmit;
3. a 4.2 pont: `railway up`.

### 4.2 Telepítés

Automatikus deploy nincs. A telepítés egy **tiszta munkafájú, `pnpm verify --docker`-rel ellenőrzött** commitról indul:

```bash
git status --porcelain && git rev-parse HEAD
```

A munkafa üres, az azonosító pedig egyezzen a PR-ban rögzítettel.

```bash
railway status
```

Ellenőrizze: a projekt `webshop`, a környezet **`staging`**. Mindig adja meg kifejezetten a környezetet:

```bash
railway up --service web --environment staging --ci --message "verify: <commit-SHA>"
```

A `railway up` a könyvtárat a `.gitignore` szerint tölti fel, nyilvános domaint **nem** hoz létre. A Railway sorrendje:

1. Docker build (díjmentes);
2. **pre-deploy:** `sh docker/predeploy.sh`, legfeljebb 900 s;
3. indítás: `node dist/ops/start.mjs`;
4. **healthcheck:** `GET /api/health` → 2xx, legfeljebb 120 s;
5. átállás az új verzióra; a régi verzió 10 s átfedés után SIGTERM-et kap, 30 s draining után leáll.

Elvárt napló:

- `prisma migrate deploy: done`
- `Demó adatok betöltve … / DEMO_ACCOUNT_PASSWORD` (a jelszó nem jelenik meg)
- `{"level":"info","message":"server starting","env":"staging","access":"basic","appUrl":"https://<…>.up.railway.app","storage":"s3",…}`

Hitelesítés nélkül minden útvonal 401-et ad, kivéve a `/api/health` végpontot.

### Ha a telepítés elbukik

| Napló | Teendő |
|---|---|
| `startup refused: invalid deployment configuration` + `issues` | Javítsa a felsorolt változókat. A korábbi verzió fut tovább. |
| `Nincs alkalmazáscím …` | Nincs generált domain: 4.1 pont 2. lépés (jóváhagyással). |
| `APP_ENV (…) nem egyezik a Railway-környezet nevével` | Rossz környezetbe kerültek a változók. **Állj!** Ellenőrizze a linkelt környezetet. |
| `startup refused: database/environment mismatch` | Rossz adatbázis. **Azonnal** vizsgálandó. |
| `prisma migrate deploy: failed` / `timed out` | Lásd a 7.2 pontot. |
| `Pre-deploy command timed out after 900 seconds` | A Railway külső korlátja lejárt. Lásd a 7.2 pontot. |
| healthcheck timeout, `database: error` | A Postgres nem fut, vagy hibás a `DATABASE_URL` referencia. |

## 5. Élő ellenőrzés (első telepítés után – eddig NEM futott)

```bash
export STG=https://<generált-cím>
```

```bash
curl -s $STG/api/health
```

Elvárt: `{"status":"ok","database":"ok","appEnv":"staging",…}`.

```bash
curl -s -o /dev/null -w '%{http_code}\n' $STG/
```

Elvárt: `401`.

```bash
curl -s -o /dev/null -w '%{http_code}\n' -u anna:<jelszó> $STG/
```

Elvárt: `200`.

```bash
curl -sI -u anna:<jelszó> $STG/ | grep -iE 'content-security|strict-transport|x-robots|cache-control'
```

- [ ] Belépés `tulajdonos@demo.webshop.test` + `DEMO_ACCOUNT_PASSWORD` → admin. A README-ben szereplő jelszó **nem** működik.
- [ ] Vendég vásárlás → mock fizetés → „fizetve”. A levél a demó postafiókban van; valódi e-mail **nem** megy ki.
- [ ] Termékkép feltöltése az adminban (Termékek › termék › Képek) → az objektum a bucketben van (Railway → uploads), a kép a termékoldalon megjelenik.
- [ ] 5 hibás jelszó → blokkolás. A `RateLimitBucket` kulcsában a **valódi kliens IP** szerepel, nem a Railway edge IP-je; ha nem, `CLIENT_IP_HEADER` szükséges ⚠️.
- [ ] A JSON-napló `level` szerint szűrhető ⚠️.
- [ ] Újratelepítés: a régi verzió kiszolgál, amíg az új healthcheck-je zöld nem lesz; leálláskor `shutdown started` jelenik meg ⚠️.
- [ ] `railway config plan --detailed-exit-code` → 0 (nincs eltérés az IaC és a valóság között).

## 6. Második fázis: `staging.example.hu` + Cloudflare Access (külön jóváhagyással)

1. **Domain és DNS-zóna (tulajdonos):**
   - Regisztrálja a domaint, és delegálja a DNS-zónát (pl. Cloudflare Free) a regisztrátornál.
   - A sikert a Cloudflare zóna **Active** állapota jelzi.
   - **DNSSEC** csak ezután: Cloudflare → DNS → DNSSEC → *Enable*, majd a DS rekord a regisztrátornál. Addig maradjon kikapcsolva, különben a zóna feloldhatatlanná válhat.
2. **Railway:** web → Settings → Networking → *Custom Domain*: `staging.example.hu`. A Railway megadja a CNAME célt és egy ellenőrző TXT rekordot.
   Ez később IaC-ben is rögzíthető (`domains: ["staging.example.hu"]`, külön PR-ral).
3. **Cloudflare DNS** (jóváhagyással):
   - CNAME `staging` → a Railway cél, **proxied**;
   - a Railway TXT rekordja;
   - SSL/TLS: **Full (strict)** ⚠️. A tanúsítvány kiadásához átmenetileg „DNS only” kellhet.
4. **Cloudflare Zero Trust Free** (jóváhagyással; fizetési adatot kér, de nem terhel):
   - csapatnév → `<csapat>.cloudflareaccess.com`;
   - Access → Applications → *Self-hosted*: `staging.example.hu`, a munkamenet legfeljebb 24 óra;
   - Policy: Allow → Include a tesztelők e-mail címei, One-time PIN bejelentkezéssel;
   - az **AUD tag** kimásolása.
5. **`.railway/railway.ts` módosítása (PR + `pnpm verify`):**
   - `STAGING_ACCESS_MODE: "cloudflare-access"`;
   - `CF_ACCESS_TEAM_DOMAIN` és `CF_ACCESS_AUD`: literál, mert nem titok;
   - `CLIENT_IP_HEADER: "cf-connecting-ip"`;
   - `APP_URL: "https://staging.example.hu"` (ettől kezdve ez a kanonikus cím, nem a generált Railway-domain);
   - a `STAGING_BASIC_AUTH` eltávolítása.

   Ezután `railway config plan`, `apply`, majd `railway up`.
6. **Ellenőrzés:**
   - `https://staging.example.hu` → Cloudflare-bejelentkezés → az oldal betölt;
   - a Railway-cím közvetlenül **403**-at ad (nincs Access-token);
   - a Railway által generált domain törölhető.

## 7. Üzemeltetés

### 7.1 Rutin

| Feladat | Hogyan |
|---|---|
| Új verzió | `pnpm verify --docker` tiszta fán → PR-frissítés → `railway up --ci` |
| IaC-változás | PR a `.railway/railway.ts`-re → `pnpm verify` → `railway config plan` (a kimenetet a PR-ba) → `apply` |
| Visszaállás | Deployments → korábbi telepítés → *Rollback*. Hobbyn az image 72 óráig él, utána *Redeploy* (újraépítés). A migrációk visszafelé kompatibilisek. |
| Titokcsere | web → Variables → edit (sealed), majd redeploy |
| Tesztelő hozzáadása vagy eltávolítása | 1. fázis: `STAGING_BASIC_AUTH`. 2. fázis: Cloudflare Access policy. |
| Munkatársi kétlépcsős belépés (2FA) | **Nem kötelező** (tulajdonosi döntés, 2026-11-22): a munkatárs az *Admin → Biztonság* oldalon önként bekapcsolhatja (QR-kód, 10 helyreállító kód); bekapcsolva minden belépésnél kéri a kódot. Kötelezővé tétel: `STAFF_MFA_REQUIRED=true` (web) – ekkor első belépéskor a beállító oldalra visz. Kulcs: `MFA_ENCRYPTION_KEY` (sealed, önálló titok). **Cseréje után minden munkatársnak újra be kell állítania** – csak indokolt esetben (kiszivárgás) cserélendő. |
| Elveszett telefon (2FA) | 1) A munkatárs helyreállító kóddal lép be, és a *Biztonság* oldalon új kódokat generál. 2) Ha a kódok sincsenek meg: a tulajdonos az *Admin → Felhasználók* oldalon „2FA visszaállítása” – a munkatárs munkamenetei megszűnnek, következő belépéskor újra beállítja. Auditnaplózott. |
| Demó munkatársak 2FA-ja (csak staging) | Jelenleg **kikapcsolva**: `DEMO_MFA_MODE=off` → a preDeploy `seed --reset-demo-mfa` lépése törli a demó munkatársak 2FA-ját (idempotens, csak demó adatbázison, valódi fiókhoz nem nyúl). Visszakapcsolás: `DEMO_MFA_MODE` törlése; ekkor a `DEMO_MFA_SEED` (sealed) a TOTP-titkok forrása, a preDeploy `seed --provision-demo-mfa` lépése állítja be. Az élő tesztek `E2E_DEMO_MFA_SEED`-ként kapják. A tesztelő a hitelesítő alkalmazásba a tulajdonostól kapott kulcsokat veszi fel. Productionben nincs demó fiók. |
| Költség | Workspace → Usage (riasztás 6 USD, hard limit 10 USD) |
| Szünet | web → a telepítés eltávolítása ⚠️; a Postgres és a bucket megmarad |
| Függőség-audit | `pnpm audit:check` – legalább havonta és minden függőségfrissítés után. Új magas/kritikus tétel vagy lejárt kivétel esetén elbukik; a kivételek a `security/audit-exceptions.json`-ban, indoklással és határidővel. |
| Outbox-futtató (cron) | `outbox` szolgáltatás, 15 percenként (`*/15 * * * *`, UTC). Új verzió: `railway up --service outbox --environment staging --ci`. Napló: `outbox worker run` sor; `dead > 0` esetén az admin rendelésoldalán „Újrapróbálás most”. Leállítás: a szolgáltatás cron-ütemezésének törlése. |

### 7.2 Sikertelen migráció (P3009) – kézi helyreállítás, nincs automatikus feloldás

**Állapot:**

- a korábbi verzió fut;
- a hibás migráció **nem** módosított semmit, mert tranzakcióban fut (a migrációs teszt igazolja);
- a Prisma „failed”-ként tartja nyilván, ezért minden további telepítés megáll.

1. A naplóból azonosítsa a migráció nevét és a hibát.
   - `lock timeout`: a táblát egy hosszú tranzakció fogta. Csendes időszakban újrapróbálható.
   - `timed out`: a migráció túl lassú. Bontsa kisebb lépésekre, vagy indexnél használjon `CREATE INDEX CONCURRENTLY`-t külön migrációban.
2. Javítsa a migrációt, vagy cserélje új migrációra. **Alkalmazott migrációt utólag soha ne írjon át.**
3. Jelölje a sikertelen migrációt visszagörgetettnek. Ez csak a nyilvántartást módosítja, az adatot nem:

   ```bash
   railway run --service web --environment staging -- prisma migrate resolve --rolled-back <migráció_neve>
   ```

   ⚠️ A `railway run` a változókat helyben adja át; a privát hálózati `DATABASE_URL` helyről nem érhető el.
   Ilyenkor a lépés egyszeri parancsként futtatandó a web konténerben, vagy átmeneti TCP-proxyval (kimenő forgalom!).
   Ez is külön döntés.
4. `pnpm verify` → `railway up`.

### 7.3 Részben feltöltött staging adatbázis (`Automatikus törlés nincs`)

Akkor fordul elő, ha a demó seed megszakadt. A preDeploy szándékosan nem töröl, hanem hibát jelez. Két út van:

- **(a)** Postgres → Data: az összes tábla ürítése (kivéve `_prisma_migrations`), majd redeploy.
- **(b)** Új, üres Postgres. Ez az IaC-ből újra létrehozható, de **destruktív és jóváhagyásköteles**.

Csak stagingben, csak szintetikus adaton.

### 7.4 Mentés és visszaállítási próba

- **Staging:** nem szükséges, a demóadat reprodukálható.
- **Production:**
  - Postgres → Backups: napi és heti ütemezés;
  - *Enable PITR*: kb. 4 hetes ablak, az engedélyezéstől számítva;
  - napi titkosított `pg_dump` a platformon kívülre;
  - havonta `pnpm db:restore-drill --from-file <mentés>`. Ez először összeveti a mentést a `.sha256` fájllal (eltérésnél nem állít vissza), majd ideiglenes adatbázisba állít vissza, és a táblánkénti sorszámot meg a migrációs listát a **mentéskori** (`.json`) adatokhoz hasonlítja.
  - A szerver fő verziójánál nem régebbi kliens kell: `PG_BIN_DIR=/usr/lib/postgresql/18/bin pnpm db:backup`. A TLS-beállítások (`sslmode` stb.) az URL-ből megmaradnak.

## 8. Production (később, külön jóváhagyással)

1. A már létező, üres `production` környezetbe kerül, **nem** duplikálással.
2. `railway link`, a `production` környezet kiválasztása, majd:

   ```bash
   railway config plan
   ```

   Ellenőrizze a különbségeket: nincs DEMO_MODE, demó seed és staging-kapu; 2 vCPU / 2 GB, `APP_URL=https://example.hu`.
3. Alkalmazás:

   ```bash
   IAC_PRODUCTION_APPROVED=approved railway config apply
   ```

   Enélkül a fájl elutasítja az alkalmazást.
4. Új, eltérő titkok (sealed); valódi `PAYMENT_PROVIDER`, `INVOICING_PROVIDER` és `EMAIL_PROVIDER` a szerződések után.
   Előfeltétel: a szolgáltató integrálva, tesztelve, és felvéve a `LIVE_PROVIDERS` listába (`src/config/runtime.ts`, PR + `pnpm verify`).
   Az élesítés utolsó, kézi lépése: `PRODUCTION_LAUNCH_APPROVED=true` (sealed). Enélkül sem a migráció, sem a szerver nem indul.
5. Az első migráció után az adatbázis jelölése:

   ```sql
   INSERT INTO "Setting"(key, value, "updatedAt") VALUES ('deployment.dataClass', '"production"', now());
   ```

6. Mentések és PITR bekapcsolása az **első valódi adat előtt**.
7. Uptime-figyelés, Cloudflare proxy a `example.hu` előtt, admin 2FA, külső penteszt.

## 9. Mit NEM csinálunk

- Nem futtatunk `railway config apply --yes --confirm-destructive`-ot.
- Nem futtatunk adatbázis-resetet, `db push`-t vagy `--accept-data-loss`-t.
- Nem kapcsoljuk be a Railway Agentet.
- Nem kapcsoljuk vissza a GitHub Actions automatikus futtatását.
- Nem kapcsolunk GitHub-autodeployt és nem állítunk be Railway-tokent CI-ben a jóváhagyás előtt.

## 10. Később: GitHub-forrás és automatikus deploy (csak az első ellenőrzött staging után, külön döntéssel)

`.railway/railway.ts`:

```ts
source: github("<github-felhasználó>/<repó>", { branch: "<staging-ág>" })
```

A GitHub-forrású szolgáltatás **alapból automatikusan deployol** pushra. Ha ez nem kívánatos, web → Settings → Source →
**Disable** autodeploy, és kézzel indítás (*Deploy Latest Commit*). A „Wait for CI” csak push-triggerű GitHub-workflow-val
működne, ilyen most nincs.

## 11. Véletlen production-telepítés – útvonalanként

A cél: production **semmilyen** úton ne induljon el véletlenül. A védelem több, egymástól független rétegű.
Az **alkalmazás maga** is megtagadja az indulást, így az útvonaltól függetlenül véd.

**Alkalmazásszintű őrök** (minden útvonalra érvényesek; unit + Docker-teszt):

| # | Őr | Hatás ma |
|---|---|---|
| A1 | `PRODUCTION_LAUNCH_APPROVED=true` nélkül production nem indul | nincs beállítva → nem indul |
| A2 | Production csak **integrált és jóváhagyott** valódi szolgáltatóval indul (`LIVE_PROVIDERS`). A lista ma **üres**. | semmilyen konfigurációval nem indulhat |
| A3 | Mock szolgáltató, `DEMO_MODE`, `ALLOW_DEMO_SEED` productionben → nem indul | – |
| A4 | `APP_ENV` = Railway-környezet neve; egyébként nem indul, és a preDeploy sem migrál | szinkronizált, másolt vagy PR-környezet nem indul |
| A5 | A preDeploy production-adatbázist csak `PRODUCTION_LAUNCH_APPROVED=true` mellett migrál | nincs migráció |
| A6 | Production nem indul demó-jelölésű vagy demófiókot tartalmazó adatbázison; staging nem csatlakozik production-jelölésűhöz | – |
| A7 | A production kanonikus címe kifejezett `APP_URL`, nem lehet generált Railway-domain | – |

**Útvonalak:**

| Útvonal | Védelem | Maradék teendő |
|---|---|---|
| `railway config apply` (IaC) production környezetre | A `.railway/railway.ts` productionre **plan és apply esetén is** hibát dob `IAC_PRODUCTION_APPROVED=approved` nélkül. Ez az apply belső plan-lépésére is érvényes (IaC-teszt). | – |
| `railway config apply --plan <fájl>` (mentett terv) | Mentett production-terv csak a fenti engedéllyel készülhet | mentett tervet csak a vizsgált környezetre alkalmazzon |
| `railway config apply --file <másik fájl>` | Az A1–A7 őrök. Ugyanakkor egy másik fájl létrehozhatja a szolgáltatást, ami infrastruktúra-költség. | szabály: csak a `.railway/railway.ts` használható |
| `railway up` | A production környezetben nincs `web` szolgáltatás ⚠️; ha mégis lenne, az A1–A5 őrök. A runbook mindig `--environment staging`-et ír. | `railway status` az `up` előtt |
| GitHub autodeploy | A `web` szolgáltatásnak nincs GitHub-forrása (IaC-teszt). Csak GitHub-forrású szolgáltatás deployol pushra. | dashboardon ne kössön repót a production környezetben |
| PR-környezetek (Railway „PR environments”) | GitHub-forrás nélkül nem jönnek létre; ha mégis, a név ≠ `APP_ENV` → A4 | Project Settings → Environments: a PR-környezetek legyenek **kikapcsolva** ⚠️ |
| Környezet-szinkron (Sync) vagy duplikálás stagingből productionbe | A sealed titkok nem másolódnak. Az `APP_ENV=staging` literál a production környezetben → A4. | production létrehozása **üres** környezetként |
| Dashboard: *Deploy Latest Commit*, *Redeploy*, *Rollback* | Csak létező production-szolgáltatáson; ott is az A1–A5 őrök | – |
| GitHub Actions (`railwayapp/config` action, Railway-token) | Nincs ilyen workflow; a CI csak kézzel indítható; nincs `RAILWAY_TOKEN` (statikus teszt) | ne adjon meg `RAILWAY_TOKEN` repó-titkot |
| Railway Agent, MCP vagy AI-ügynök | Nincs aktiválva; ebben a fejlesztői környezetben nincs Railway CLI és token | ne aktiválja; ügynöknek ne adjon production-tokent |
| Railway sablon vagy egyéb image | A production környezet üres; minden indítás ugyanígy az A1–A7 őrökön megy át | – |
| Helyi `pnpm db:deploy` vagy seed production adatbázisra | Production adatbázis ma nincs. A seed productionben soha nem fut (`demoSeedPolicy`); a publikus TCP-proxy nincs bekapcsolva. | később: production `DATABASE_PUBLIC_URL` ne kerüljön fejlesztői gépre |

**Összegzés:**

- Ma a production környezet üres.
- Az IaC nem kezeli jóváhagyás nélkül.
- A kód nem indulhat el benne, mert nincs élesítési jóváhagyás, és a valódi szolgáltató-integráció sincs kész.
- A nem kódolható maradék két dashboard-beállítás: a PR-környezetek kikapcsolása, és GitHub-repó ne legyen bekötve a production környezetben.

