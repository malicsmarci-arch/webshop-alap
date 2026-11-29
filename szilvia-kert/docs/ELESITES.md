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
- **Titkok:** `SESSION_SECRET` (`openssl rand -hex 32`), `ADMIN_PASSWORD` (min. 12 karakter).

## 3. Build és indítás (Docker)
A `SITE_URL` a build során ég be az oldalakba (canonical, sitemap), ezért build-argumentum:

```bash
docker build --build-arg SITE_URL=https://www.pelda.hu --build-arg PUBLIC_INDEXING=false -t szilvia-kert .
```

Railway-n: a szolgáltatás *Root Directory* beállítása `szilvia-kert`, a változók a szolgáltatásnál adhatók meg
(a build is látja őket). Indításkor a migrációk automatikusan lefutnak. Állapotellenőrzés: `/api/health`.

## 4. Előnézet Szilviának
Élesítés előtt `PREVIEW_BASIC_AUTH=szilvia:valami-jelszo` – az oldal jelszóval védett, a keresők nem látják.

## 5. Indexelés bekapcsolása
Ha minden adat a helyén van: `PUBLIC_INDEXING=true` (build-argumentumként **és** futásidejű változóként), a
`PREVIEW_BASIC_AUTH` törlése, majd:
1. Google Search Console: domain hitelesítése, `https://…/sitemap.xml` beküldése.
2. Google Cégprofil létrehozása / összekötése a weboldallal (azonos név, telefonszám, település).
3. Próba-ajánlatkérés éles környezetben: megérkezik-e az e-mail a fotókkal, megjelenik-e az `/admin` felületen.

## 6. Üzemeltetés
- Az `/admin` tetején megjelenik, ha valami nincs beállítva (pl. nincs e-mail-értesítés).
- Ajánlatkérés törlése (pl. az érintett kérésére): az adott kérés oldalán, a fotókkal együtt törlődik.
- Félbehagyott kitöltések fotói 48 óra után maguktól törlődnek.
- Adatbázis-mentés: a tárhelyszolgáltató napi mentése vagy `pg_dump`.
