# Élesítés lépésről lépésre

Az oldalnak nincs adatbázisa, tárhelye és e-mail-küldése: egyetlen kis Node-szolgáltatás.

## 1. Üzleti adatok

`pnpm content:check` kilistázza, mi hiányzik a `src/config/site.ts`-ből. Élesítés előtt kell:

- **Impresszum**: üzemeltető neve, címe, adószáma, nyilvántartási száma, tárhelyszolgáltató adatai.
- **E-mail-cím az impresszumba** (`legal.email`): az elektronikus kereskedelmi törvény (2001. évi CVIII. tv. 4. §)
  szerint a szolgáltató elektronikus levelezési címét közzé kell tenni. Az oldal máshol nem mutat e-mailt, és nem
  kér e-mailezést – de ez az egy sor jogi kötelezettség. Jogásszal/könyvelővel érdemes megerősíteni.
- **Facebook-oldal címe** (`social.facebook`) – amint megvan, a link megjelenik.
- Valódi fotók, ha lesznek (`src/assets/`, illetve referenciák: `src/content/gallery.ts`).

## 2. Környezeti változók

| Változó | Kötelező | Mire való |
| --- | --- | --- |
| `SITE_URL` | igen (buildkor is) | a végleges cím: canonical, sitemap, megosztási kép |
| `PUBLIC_INDEXING` | – | amíg nem `true`, minden oldal noindex |
| `PREVIEW_BASIC_AUTH` | – | `felhasználó:jelszó` – jelszavas előnézet |
| `NEXT_PUBLIC_GA4_ID` | – | Google Analytics 4 (hozzájárulás után) |

## 3. Build és indítás (Docker)

```bash
docker build --build-arg SITE_URL=https://www.pelda.hu -t silvania-kert .
docker run -p 3000:3000 -e SITE_URL=https://www.pelda.hu silvania-kert
```

Állapotjelző: `/api/health`.

## Staging a Railway-n (önálló projekt)

A staging **külön Railway-projekt** (`szilvia-kert-staging`), a webshop-sablon Railway-projektjét és a repó
gyökerében lévő `.railway/` mappát nem érinti. A konfiguráció forrása: `szilvia-kert/.railway/railway.ts`
(egyetlen `web` szolgáltatás, nincs GitHub-forrás, titok nincs a fájlban).

- Cím: https://web-staging-2695e0e5.up.railway.app (jelszavas előnézet).
- Telepítés: a `szilvia-kert` mappa tartalma tömörítve a projekt `up` végpontjára (Railway API), vagy saját
  gépről bejelentkezett CLI-vel: `railway up` a `szilvia-kert` mappából.
- A projektben a korábbi (űrlapos) változatból megmaradhat egy `Postgres` szolgáltatás, egy kötet és egy üres
  `uploads` bucket. Az oldal egyiket sem használja; a Railway felületén törölhetők.

## 4. Előnézet
Élesítés előtt `PREVIEW_BASIC_AUTH=szilvia:valami-jelszo` – az oldal jelszóval védett, a keresők nem látják.

## 5. Indexelés bekapcsolása
Amíg az oldal nem indexelhető, a tiltást a `noindex` fejléc és meta-címke végzi; a `robots.txt` ilyenkor is engedi a
bejárást (különben a robot nem látná a `noindex` jelzést), de sitemapet nem hirdet.

Ha minden adat a helyén van: `PUBLIC_INDEXING=true` (build-argumentumként **és** futásidejű változóként), a
`PREVIEW_BASIC_AUTH` törlése, majd:
1. Google Search Console: domain hitelesítése, `https://…/sitemap.xml` beküldése.
2. Google Cégprofil létrehozása / összekötése a weboldallal (azonos név, telefonszám, település).
3. Próba telefonról: a hívásgombok (fejléc, alsó sáv, kapcsolat oldal) valóban a tárcsázót nyitják-e a jó számmal.

## 6. Üzemeltetés
Nincs mit karbantartani: nincs adatbázis, nincs tárolt személyes adat, nincs időzített feladat.
Tartalom módosítása = fájl átírása (`src/config`, `src/content`) és új telepítés.
A telefonkattintások a szerver naplójában számolhatók (lásd `docs/MERES.md`).
