# Staging biztonsági ellenőrzőlista

> A staging **nem nyilvános demóoldal**: csak meghatalmazott tesztelők érhetik el.
> Jelölések: ✅ implementálva és automatizáltan tesztelve · 🔧 a telepítéskor kell beállítani vagy ellenőrizni ·
> ⚠️ élő Railway/Cloudflare-környezetben még nem ellenőrzött.
> A tesztek: `pnpm verify` (unit, integráció, E2E) és `pnpm smoke:docker` (a valódi Docker image-en).

## 1. Hozzáférés-védelem

A Railway által adott publikus URL önmagában **nem védelem**. A Cloudflare DNS-proxy **nem hitelesít**;
ahhoz Cloudflare Access alkalmazás kell. Ezért a kapu **az alkalmazásban** fut (`src/server/access-gate.ts`),
és a Railway-cím közvetlen hívásakor is érvényes.

| # | Ellenőrzés | Állapot |
|---|---|---|
| 1.1 | `APP_ENV=staging` mellett hozzáférés-védelem nélkül (`STAGING_ACCESS_MODE` üres vagy `off`) a szerver **nem indul el** | ✅ unit + Docker |
| 1.2 | Hibás vagy hiányos kapukonfiguráció futás közben → **503, zárva** (fail closed) | ✅ unit |
| 1.3 | **1. fázis – Basic Auth** (`STAGING_ACCESS_MODE=basic`).<br>Egyéni felhasználó:jelszó párok tesztelőnként; jelszó min. 16 karakter; példa-jelszó és ismert jelszó tiltott.<br>Konstans idejű összehasonlítás, az összes felhasználóra. | ✅ unit + Docker (401 → 200) |
| 1.4 | **2. fázis – Cloudflare Access** (`STAGING_ACCESS_MODE=cloudflare-access`): a `Cf-Access-Jwt-Assertion` JWT aláírása a csapat JWKS-kulcsaival (RS256), valamint az `iss`, `aud` és `exp` ellenőrzése. Hiányzó, idegen, lejárt vagy rossz audience-ű token → 403. | ✅ unit (helyi kulcspárral aláírt tokenekkel); ⚠️ valódi Cloudflare-rel nem |
| 1.5 | A kapu **minden** útvonalra érvényes: oldalak, API, statikus fájlok, Server Actionök, webhookok. Egyetlen kivétel a `/api/health`, amely csak állapotot ad vissza. | ✅ unit + Docker |
| 1.5a | Alapértelmezés: Basic Auth egy tesztelői párossal (`STAGING_ACCESS_MODE=basic`); Cloudflare Access opcionális (`cloudflare-access`). | ✅ |
| 1.6 | Cloudflare Access policy: csak a megnevezett e-mail címek (vagy egy szűk csoport), egyszeri e-mail kóddal. Munkamenet-hossz legfeljebb 24 óra. | 🔧 Cloudflare Zero Trust felület |
| 1.7 | Cloudflare-proxy esetén a generált `*.up.railway.app` cím törölhető, hogy egyetlen belépési pont maradjon (`staging.<domain>`). | 🔧 ajánlott |
| 1.8 | A Basic Auth jelszavak és a Cloudflare AUD kizárólag Railway változóban vannak (sealed ⚠️), nem a repóban. | 🔧 |
| 1.10 | **Automatikus deploy tiltva:** a `web` szolgáltatásnak nincs GitHub-forrása a `.railway/railway.ts`-ben (IaC-teszt ellenőrzi); telepítés csak `railway up`-pal, ellenőrzött commitról. A GitHub Actions is ki van kapcsolva. | ✅ IaC-teszt |
| 1.11 | Az IaC nem tartalmaz domaint; a generált Railway-cím és a custom domain külön, jóváhagyott lépés. A `railway up` nem tesz publikussá szolgáltatást. | ✅ IaC-teszt · 🔧 |
| 1.9 | Tesztelő kiléptetése: Basic módban a párját ki kell venni a `STAGING_BASIC_AUTH` értékéből (újratelepítés). Cloudflare módban a policy-ből kell eltávolítani. | 🔧 eljárás: runbook |

## 2. Hitelesítés és munkamenet

| # | Ellenőrzés | Állapot |
|---|---|---|
| 2.1 | `SESSION_SECRET` és `PAYMENT_WEBHOOK_SECRET` kötelező, min. 32 karakter, nem lehet példa-érték, és a kettő nem lehet azonos. Ellenkező esetben a szerver nem indul. | ✅ unit + Docker |
| 2.2 | A staging és a production titkai különbözőek. Az indulási napló 8 karakteres SHA-256 ujjlenyomatot ír, amellyel ez a titok felfedése nélkül ellenőrizhető. | ✅ (napló) · 🔧 összevetés a production indulásakor |
| 2.3 | A munkamenet-süti `__Host-vrl_session`, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, Domain nélkül. Így a staging és a production sütije nem keveredhet. | ✅ Docker (valódi böngészővel) |
| 2.4 | A munkamenet-token az adatbázisban csak SHA-256 hash-ként van tárolva, 30 napos lejárattal. | ✅ (meglévő) |
| 2.5 | A nyilvánosan ismert demójelszó (`README`) staging és production környezetben **soha nem fogadható el**, akkor sem, ha az adatbázisban az van. | ✅ Docker (böngészővel) |
| 2.6 | A staging demófiókok saját, erős `DEMO_ACCOUNT_PASSWORD` jelszót kapnak; enélkül a seed nem fut. | ✅ unit + Docker |
| 2.7 | Admin és partner jogosultság: szerveroldali `requireStaff` / `requirePartner` minden oldalon és műveletben (statikus audit teszt), valamint partneri adatizoláció. | ✅ (meglévő: statikus audit + integráció + E2E) |
| 2.8 | A demó admin fiókok a staging után cserélendők vagy törlendők. Productionben demófiók nem lehet (az indulás megtagadva). | ✅ production-őr · 🔧 staging |
| 2.9 | Munkatársi kétlépcsős belépés (TOTP, RFC 6238): alapértelmezésben **nem kötelező**, önkéntes (`STAFF_MFA_REQUIRED=true` telepített környezetben kötelezővé teszi). Aki bekapcsolta, annál a második faktor a munkamenethez kötött (`requireStaff`, admin layout). `STAFF_MFA_REQUIRED=true` (telepített környezetben) mindenkinek kötelezővé teszi. A demó munkatársi fiókokon kikapcsolva (`DEMO_MFA_MODE=off` → preDeploy `seed --reset-demo-mfa`, csak demó adatbázison). ⚠️ Elfogadott kockázat élesben. | ✅ unit + integráció + E2E + Docker (a kötelező ág a füsttesztben) |
| 2.10 | 2FA-titkok AES-256-GCM-mel titkosítva (`MFA_ENCRYPTION_KEY`, önálló, kötelező titok); a munkamenet-felhasználóban titok nem szerepel. Visszajátszás ellen a felhasznált kódlépés tárolódik; hibás kódokra fiókonként 5 / 15 perc fékezés; 10 egyszer használható helyreállító kód, csak hash-ként. | ✅ unit + integráció (egyidejű kérésekkel is) |
| 2.11 | Elveszett eszköz: tulajdonosi visszaállítás (minden munkamenet megszűnik), auditnaplóval; saját magát nem állíthatja vissza. | ✅ integráció + E2E |

## 3. Kérésfékezés (rate limiting)

Postgres-alapú, rögzített ablakos számláló, atomi SQL-lel (`src/server/rate-limit.ts`). Több példányon és
újraindítás után is közös; adatbázis-hiba esetén naplózott „fail open”.

| Végpont | Korlát | Kulcs |
|---|---|---|
| Bejelentkezés: sikertelen próbálkozás | 5 / 15 perc fiókonként, 20 / 15 perc IP-címenként | e-mail, IP |
| Regisztráció | 10 / óra | IP |
| Partner-regisztráció | 5 / óra | IP |
| Képfeltöltés (csak munkatárs) | 40 / 10 perc | IP |
| Eseménygyűjtő (`/api/analytics`) | 600 / perc | IP |

| # | Ellenőrzés | Állapot |
|---|---|---|
| 3.1 | Ablak, túllépés, újraindulás, párhuzamos kérések atomi számlálása | ✅ integráció (valós Postgres) |
| 3.2 | 5 hibás jelszó után a helyes jelszó is blokkolva | ✅ Docker (böngészővel) |
| 3.3 | Kliens IP: az `X-Forwarded-For` **utolsó** eleme (a legközelebbi proxy fűzi hozzá; az eleje hamisítható). Cloudflare-proxy mögött `CLIENT_IP_HEADER=cf-connecting-ip` (staging IaC), de a fejléc **csak akkor számít, ha a közvetlen küldő Cloudflare-edge** (hivatalos IP-lista: `src/server/cloudflare-ips.ts`) – a Cloudflare megkerülésével nem hamisítható. | ✅ unit + integráció · ⚠️ a Railway edge XFF-viselkedése élőben közvetetten ellenőrzött |
| 3.4 | Durva DDoS ellen a Cloudflare proxy (2. fázis) véd; alkalmazásszinten csak fékezés van | 🔧 |

## 4. Biztonsági fejlécek és CSP

Futásidőben, minden válaszon (`src/config/security-headers.ts`, middleware):

| Fejléc | Érték (staging) |
|---|---|
| `Content-Security-Policy` | `default-src 'self'`; `script-src 'self' 'unsafe-inline'` (eval nélkül); `style-src 'self' 'unsafe-inline'`; `img-src 'self' data: blob:`; `connect-src 'self'`; `frame-src 'none'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'self'`; `upgrade-insecure-requests` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` |
| `X-Robots-Tag` | `noindex, nofollow, noarchive` (stagingben mindig) |
| `Cache-Control` | `private, no-store` (a statikus, hash-elt fájlok kivételével) |
| további | `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin` |

| # | Ellenőrzés | Állapot |
|---|---|---|
| 4.1 | Nincs külső szkript-, kép-, betűtípus- vagy kapcsolatforrás; a GA csak productionben és csak beállított azonosítóval | ✅ unit |
| 4.2 | Az éles CSP mellett a belépés (2FA-beállítással) és a termékoldal működik, CSP-sértés nélkül | ✅ Docker (böngészővel) |
| 4.3 | `robots.txt` mindent tilt; `PUBLIC_INDEXING=true` stagingben → nem indul | ✅ Docker + unit |
| 4.4 | A Server Actionök Origin-ellenőrzése (Next.js beépített) | ✅ (keretrendszer) |

## 5. Feltöltések

| # | Ellenőrzés | Állapot |
|---|---|---|
| 5.1 | Legfeljebb 10 MB. A típust a tartalom alapján (magic bytes) állapítjuk meg, nem a fájlnév vagy a kliens MIME-típusa alapján. Csak JPEG, PNG, WebP. | ✅ (meglévő) + E2E |
| 5.2 | Újrakódolás WebP-be: az EXIF/GPS metaadat eltűnik, és a rosszindulatú tartalom sem marad meg | ✅ (meglévő) |
| 5.3 | Privát tárolás: a bucket nem publikus; a fájlt csak jogosultság-ellenőrzés után adjuk ki (`/api/uploads/[id]`) | ✅ kód · 🔧 a bucket ne legyen publikus |
| 5.4 | A tárolási kulcsot a szerver generálja (véletlen); útvonal-bejárás ellen ellenőrizve (helyi és S3 meghajtó) | ✅ unit |
| 5.5 | S3: SigV4 aláírás, a tartalom SHA-256 hash-e is aláírva (integritás) | ✅ unit (hamis S3-szerverrel) |
| 5.6 | Railway-n helyi tárolás csak volume-mal; volume nélkül a szerver nem indul | ✅ unit + Docker |
| 5.7 | Kérésméret-korlát: JSON 64 KB, Server Action 12 MB | ✅ (meglévő) |

## 6. Titkok és repository

| # | Ellenőrzés | Állapot |
|---|---|---|
| 6.1 | A repóban nincs valódi kulcs. A `.env` gitignore-olt; a `.env.example` és `.env.staging.example` csak helykitöltőt tartalmaz (statikus teszt) | ✅ |
| 6.2 | A Dockerfile-ban nincs titok; build-argumentum csak `NEXT_PUBLIC_*` és verzió lehet (statikus teszt). A `.env*` nem kerül a build-kontextusba. | ✅ |
| 6.3 | A titok nem kerül naplóba (kulcsnév alapú kitakarás). A Docker-teszt ellenőrzi, hogy a valódi titkok és jelszavak nem jelennek meg a naplóban. | ✅ unit + Docker |
| 6.4 | A `/api/health` nem ad ki titkot | ✅ Docker |
| 6.5 | A titkos változók **sealed** módban (értékük a felületen és API-n nem olvasható, környezetduplikáláskor nem másolódik). Az IaC-ben csak `preserve()` szerepel. Hobbyn nincsenek munkaterület-tagok. | ✅ IaC-teszt · 🔧 sealelés |
| 6.7 | `APP_ENV` és a Railway-környezet neve egyezik, különben nem indul. Ez megakadályozza, hogy stagingből másolt változók productionben fussanak. | ✅ unit + Docker |
| 6.8 | Production `railway config plan` és `apply` is csak `IAC_PRODUCTION_APPROVED=approved` mellett; ismeretlen környezetre az IaC hibát dob | ✅ IaC-teszt |
| 6.9 | Production nem indul és nem migrál `PRODUCTION_LAUNCH_APPROVED=true` nélkül. Csak integrált valódi szolgáltatóval indul; ilyen ma nincs, ezért **ma semmilyen útvonalon nem indulhat**. | ✅ unit + Docker |
| 6.10 | 1. fázis: `APP_URL` nélkül a generált Railway HTTPS-domain a kanonikus cím. Domain nélkül a staging nem indul. A production címe nem lehet generált domain. | ✅ unit + Docker |
| 6.11 | PR-környezetek kikapcsolva; GitHub-repó nincs bekötve a production környezetben | 🔧 dashboard ⚠️ |
| 6.6 | A GitHub-integráció csak a bolt saját repójához kap hozzáférést | 🔧 |

## 7. Integrációk és adatok

| # | Ellenőrzés | Állapot |
|---|---|---|
| 7.1 | Stagingben `PAYMENT_PROVIDER`, `INVOICING_PROVIDER` és `EMAIL_PROVIDER` csak mock vagy dev-outbox lehet. Valódi szolgáltatóval a szerver nem indul, így stagingből **nem megy ki e-mail**, és nincs valódi fizetés vagy számla. | ✅ unit + Docker |
| 7.2 | A mock fizetési webhook stagingben él (aláírás-ellenőrzéssel), de a kaput nem kerüli meg; productionben 404 | ✅ Docker |
| 7.3 | Production: mock szolgáltató, `DEMO_MODE`, `ALLOW_DEMO_SEED` → nem indul | ✅ unit |
| 7.4 | Production nem indul demóadatbázison (jelölő vagy demófiók miatt); staging nem csatlakozik production adatbázishoz | ✅ unit + integráció + Docker |
| 7.5 | A staging adatbázisban **kizárólag szintetikus adat** van. Valódi ügyféladatot importálni tilos. A tesztelők a regisztrációnál `.test` vagy saját tesztcímet használjanak. | 🔧 szabály (a tesztelői tájékoztatóban) |
| 7.6 | A GA4 mérés stagingben tiltott | ✅ unit |

## 8. Domain és DNS

| # | Ellenőrzés | Állapot |
|---|---|---|
| 8.1 | Domain regisztrálva, DNS-zóna (pl. Cloudflare Free) aktív | 🔧 tulajdonos |
| 8.2 | DNSSEC csak sikeres delegálás és aktív zóna után kapcsolandó be (DS rekord a regisztrátornál) | 🔧 |
| 8.3 | `staging.<domain>`: Railway custom domain a web szolgáltatáson + CNAME és `_railway-verify` TXT rekord. Proxy (narancs felhő) csak a tanúsítvány kiállítása után, SSL/TLS **Full (strict)** móddal. Proxy esetén a `cf-connecting-ip` csak Cloudflare-edge IP-ről fogadható el (`src/server/cloudflare-ips.ts`). | 🔧 |
| 8.4 | Gyökérdomain, `www`, MX: csak az indulás / e-mail beállításakor (SPF, DKIM, DMARC) | 🔧 |
| 8.5 | A Cloudflare Access a `Cf-Access-Jwt-Assertion` fejléc ellenőrzését ajánlja (a sütiét nem) – a kapu ezt teszi | ✅ a hivatalos dokumentáció szerint |

## 9. Telepítés előtti „go / no-go”

- [ ] `pnpm verify` zöld, tiszta munkafán, a telepítendő commiton
- [ ] `pnpm verify --docker` (benne a production image füsttesztje) zöld ugyanazon a commiton
- [ ] `railway config plan` – csak a várt létrehozások/módosítások, **törlés nincs**
- [ ] `pnpm env:check --file <staging változók>` → 0 probléma (a fájl helyben, a repón kívül)
- [ ] Minden titok újonnan generált, egyedi, csak a Railway változókban van
- [ ] Tesztelők névsora és csatornája megvan (a Basic jelszavak átadása jelszókezelőn, nem e-mailben vagy chaten)
- [ ] Első telepítés után a runbook „Élő ellenőrzés” fejezete hiánytalan
