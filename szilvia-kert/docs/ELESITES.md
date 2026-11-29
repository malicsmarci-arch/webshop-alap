# Élesítés lépésről lépésre

## 1. Üzleti adatok
`pnpm content:check` – a KRITIKUS tételek nélkül az oldal nem élesíthető (jogi oldalak, elérhetőség).
Az adatok a `src/config/site.ts` fájlba kerülnek. Az adatkezelési tájékoztató tervezet: jogi átnézés szükséges.

## 2. Infrastruktúra
- **PostgreSQL 16** adatbázis (`DATABASE_URL`).
- **Tartós tárhely a fotóknak:** vagy csatolt kötet (`STORAGE_DRIVER=local`, `UPLOAD_DIR` a köteten – a Dockerfile
  alapértéke `/data/uploads`), vagy S3-kompatibilis privát tároló (`STORAGE_DRIVER=s3`).
- **E-mail:** Brevo-fiók hitelesített feladó domainnel → `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, `EMAIL_FROM`,
  `NOTIFY_EMAIL` (ide érkeznek az értesítések a fotókkal). E nélkül a kérések csak az `/admin` felületen látszanak.
- **Titkok:** `SESSION_SECRET` (`openssl rand -hex 32`) és az admin jelszó. Ajánlott a kivonatolt forma:
  `pnpm admin:hash` bekéri a jelszót, és kiírja a beállítandó `ADMIN_PASSWORD_HASH` értéket – így a környezeti
  változókhoz hozzáférő sem látja a jelszót. (A nyílt `ADMIN_PASSWORD`, min. 12 karakter, továbbra is működik.)
- **Megőrzési idő:** `QUOTE_RETENTION_MONTHS` (pl. `12`). Ennyi hónap után az ajánlatkérés a fotókkal együtt
  automatikusan törlődik, kivéve a „Megrendelte” állapotúakat. **Az értéket Szilvia (az adatkezelő) határozza meg**;
  amíg nincs beállítva, nincs automatikus törlés, az adatkezelési tájékoztatóban pedig hiányjelzés áll a helyén.
  A tájékoztató mindig a ténylegesen beállított értéket mutatja.
- **Proxy az alkalmazás előtt – kötelező.** A konténert közvetlenül az internetre kitenni tilos: a látogató IP-címét
  (kérésfékezés, belépési próbálkozás-korlát) a proxy által hozzáfűzött `X-Forwarded-For` adja. Egy proxy esetén
  (Railway, nginx) nincs teendő; CDN + platform-proxy esetén `TRUSTED_PROXY_HOPS=2`, Cloudflare mögött
  `CLIENT_IP_HEADER=cf-connecting-ip`. Hibás beállítás ellen IP-független globális korlátok is védenek.
- **Feltöltési méret:** az alkalmazás 8 MB fölött 413-mal elutasít; a proxyn is érdemes 10 MB-os korlátot beállítani.

## 3. Build és indítás (Docker)
A `SITE_URL` a build során ég be az oldalakba (canonical, sitemap), ezért build-argumentum. **Nélküle, vagy nem
`https://` címmel a build hibával megáll** – így nem készülhet localhostos canonicallal éles kép. Ha a futásidejű
`SITE_URL` vagy `PUBLIC_INDEXING` eltér a buildkoritól, az indulási napló és az `/admin` figyelmeztet, és az
indexelés tiltva marad.

```bash
docker build --build-arg SITE_URL=https://www.pelda.hu --build-arg PUBLIC_INDEXING=false -t szilvia-kert .
```

Railway-n: a szolgáltatás *Root Directory* beállítása `szilvia-kert`, a változók a szolgáltatásnál adhatók meg
(a build is látja őket). Indításkor a migrációk automatikusan lefutnak. Állapotellenőrzés: `/api/health`.

## Staging a Railway-n (önálló projekt)

A staging **külön Railway-projekt** (`szilvia-kert`), saját adatbázissal és bucket-tel – a webshop-sablon
Railway-projektjét és a repó gyökerében lévő `.railway/` mappát nem érinti. A konfiguráció forrása:
`szilvia-kert/.railway/railway.ts` (a sablon gyakorlatát követi: nincs GitHub-forrás, a titkok nincsenek a fájlban).

### A jelenleg futó staging (2026-11-29)

- Projekt: `szilvia-kert-staging` · környezet: `staging` · cím: https://web-staging-2695e0e5.up.railway.app
- Szolgáltatások: `web` (a változatlan `Dockerfile`-ból épül), `Postgres` (saját kötettel).
- **A fotók kötetre kerülnek** (`/data`, `STORAGE_DRIVER=local`, `RAILWAY_RUN_UID=0`, hogy a konténer írni tudja a
  Railway által root tulajdonnal csatolt kötetet). A lenti konfigurációs fájl bucketet ír le; a bucket környezetbe
  állítása az API-n keresztül nem sikerült, ezért a futó staging ettől eltér. A projektben maradt egy üres,
  használaton kívüli `uploads` bucket – a Railway felületén törölhető.
- A telepítés a Railway API-n keresztül történt (a munkaterület-szintű tokennel a CLI nem köthető projekthez).
  Új verzió feltöltése ugyanígy megy: a `szilvia-kert` mappa tartalma tömörítve a projekt `up` végpontjára.
  Saját gépről, bejelentkezett CLI-vel a lenti `railway up` parancs az egyszerűbb út.
- Itt futott le először a változatlan Dockerfile (az `apt` lépéssel együtt), és itt derült ki a kódolt zárójeles
  statikus útvonalak hibája is, amelyet a middleware azóta kezel.

### Újraépítés a konfigurációs fájlból

Minden parancs a `szilvia-kert` mappából fut. **Az alábbi CLI-lépéseket nem lehetett kipróbálni** (lásd fent); a
konfiguráció kiértékelését teszt ellenőrzi (`src/server/railway-iac.test.ts`).

1. Projekt és környezet (egyszer):

```bash
railway init --name szilvia-kert
```

```bash
railway environment new staging
```

2. Erőforrások létrehozása a konfigurációból (web, Postgres, bucket) – előbb a terv, utána az alkalmazás:

```bash
railway config plan
```

```bash
railway config apply
```

3. Nyilvános cím a web szolgáltatásnak (a kiírt `*.up.railway.app` cím lesz a `SITE_URL`):

```bash
railway domain --service web
```

4. Változók. A titkok értéke a szabványos bemenetről érkezik, így nem kerül a parancssori előzményekbe:

```bash
printf 'https://<a-3-lépésben-kapott-cím>' | railway variable set SITE_URL --stdin --service web
```

```bash
openssl rand -hex 32 | railway variable set SESSION_SECRET --stdin --service web
```

```bash
pnpm admin:hash
```

   A kiírt `scrypt$…` értéket állítsa be `ADMIN_PASSWORD_HASH` néven, az előnézet jelszavát pedig
   `PREVIEW_BASIC_AUTH` néven (`felhasznalo:jelszo` formában), ugyanígy `--stdin`-nel.

5. Telepítés (a build a `SITE_URL`-t beégeti; nélküle hibával megáll):

```bash
railway up --service web --environment staging --ci
```

6. Ellenőrzés: `https://<cím>/api/health` → `{"ok":true}`; a főoldal a `PREVIEW_BASIC_AUTH` jelszavát kéri;
   próba-ajánlatkérés fotóval, majd `/admin`.

Tudnivalók:
- A staging alvó módban fut (költségkímélés): az első kérés ébredéskor lassabb, és alvás közben az időzített
  karbantartás sem fut.
- A fotók a bucketbe kerülnek (`STORAGE_DRIVER=s3`), nem a konténerbe – újratelepítéskor megmaradnak.
- E-mail stagingen nem megy ki (`EMAIL_PROVIDER=log`); a kérések az `/admin` felületen látszanak.

## 4. Előnézet Szilviának
Élesítés előtt `PREVIEW_BASIC_AUTH=szilvia:valami-jelszo` – az oldal jelszóval védett, a keresők nem látják.

## 5. Indexelés bekapcsolása
Amíg az oldal nem indexelhető, a tiltást a `noindex` fejléc és meta-címke végzi; a `robots.txt` ilyenkor is engedi a
bejárást (különben a robot nem látná a `noindex` jelzést), de sitemapet nem hirdet.

Ha minden adat a helyén van: `PUBLIC_INDEXING=true` (build-argumentumként **és** futásidejű változóként), a
`PREVIEW_BASIC_AUTH` törlése, majd:
1. Google Search Console: domain hitelesítése, `https://…/sitemap.xml` beküldése.
2. Google Cégprofil létrehozása / összekötése a weboldallal (azonos név, telefonszám, település).
3. Próba-ajánlatkérés éles környezetben: megérkezik-e az e-mail a fotókkal, megjelenik-e az `/admin` felületen.

## 6. Üzemeltetés
- Az `/admin` tetején megjelenik, ha valami nincs beállítva (pl. nincs e-mail-értesítés).
- **Időzített karbantartás:** a szerver 15 percenként (és indulás után fél perccel) magától lefuttatja: a
  félbehagyott kitöltések 48 óránál régebbi fotóinak törlését, az elakadt e-mailek újraküldését, a lejárt
  kérésfékező számlálók és munkamenetek törlését. Külön ütemező nem kell hozzá.
- **E-mail-hiba:** ha az értesítés nem megy ki, a kérés akkor is megvan az adminban, a rendszer pedig növekvő
  várakozással (1, 2, 4 … perc, legfeljebb 8 kísérlet) újrapróbálja.
  Az admin tetején piros figyelmeztetés jelzi, ha van ki nem ment értesítés.
- **Kilépés:** a munkamenet a szerveren is megszűnik; egy korábban lemásolt süti kilépés után nem használható.
- **Kéretlen szűrő:** a robotgyanús beküldéseket a rendszer nem dobja el, hanem „Kéretlen” állapotban menti,
  értesítés nélkül. Időnként érdemes átnézni őket – előfordulhat köztük valódi érdeklődő.
- Ajánlatkérés törlése (pl. az érintett kérésére): az adott kérés oldalán, a fotókkal együtt törlődik.
- Félbehagyott kitöltések fotói 48 óra után maguktól törlődnek (időzített karbantartás).
- Adatbázis-mentés: a tárhelyszolgáltató napi mentése vagy `pg_dump`.
