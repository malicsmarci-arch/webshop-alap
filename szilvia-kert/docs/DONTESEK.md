# Döntések

## 1. A `webshop-alap` audit eredménye

A kiinduló repó egy Next.js 15 + Prisma/PostgreSQL B2C/B2B webshop: ~930 soros adatmodell (termék, készlet, kosár,
rendelés, fizetés, számla, partnerprogram), admin munkatársi szerepkörökkel és kétlépcsős belépéssel, Barion /
Számlázz.hu / Brevo adapterek, Railway-telepítés indulási tiltásokkal, kiterjedt tesztkészlet.

| Terület | Megállapítás | Döntés |
|---|---|---|
| Kereskedelmi logika (katalógus, kosár, pénztár, árlisták, számlázás, fuvar) | egy szolgáltatói oldalnak nincs rá szüksége | **nem vettük át** |
| Adatmodell, munkatársi szerepkörök, MFA, auditnapló | egyetlen vállalkozónak túlméretezett; a `production` környezet a sablonban szándékosan el sem indul (üres `LIVE_PROVIDERS`) | **nem vettük át**; helyette 4 táblás séma és egyjelszavas postafiók |
| Fájltárolás (helyi kötet / S3, útvonal-bejárás elleni védelem) | jól megírt, tesztelt | **átvettük**, törléssel kiegészítve |
| Képfeltöltés | csak munkatársaknak szólt; WebP-re kódol; HEIC-et a `sharp` valójában nem tud olvasni | **az elvet vettük át** (tartalom-alapú típusfelismerés, újrakódolás = EXIF/GPS törlése), nyilvános, kitöltéshez kötött feltöltésre újraírva |
| Kérésfékezés (Postgres, atomi SQL), kliens-IP meghatározás | pontos, Redis nélkül működik | **átvettük** |
| Biztonsági fejlécek (CSP), strukturált naplózás személyesadat-kitakarással | jó alap | **átvettük**, egyszerűsítve |
| Brevo e-mail-adapter | működő, de a rendelési outboxhoz kötött | **egyszerűsítve átvettük** (csatolmánnyal bővítve) |
| „Noindex, amíg nincs engedély” elv, saját kiszolgálású betűk | jó gyakorlat | **átvettük** |
| Formok | szerverakciókra épülő admin-űrlapok; nyilvános, többlépéses űrlap nincs | újat írtunk |
| SEO | termékekre szabott | újat írtunk |

**Miért külön mappa?** A sablon érintetlen marad (más projekthez továbbra is használható), ez az alkalmazás pedig
önállóan telepíthető, vagy egy mozdulattal saját repóba emelhető. Technikai adósságot így nem örököl: nincs benne
használaton kívüli kereskedelmi kód.

> Az 1. pont az eredeti (űrlapos) változat idején készült; a sablonból átvett szerveroldali részek nagy része a
> 2026. decemberi átalakítással kikerült (lásd 2. pont). A sablon maga változatlan.

## 2. A megrendelői egyeztetés utáni átalakítás (2026. december)

Szilvia észrevételei (Excel + mintaképek) és az utána tisztázott döntések alapján:

| Kérés | Megoldás |
|---|---|
| Márkanév | **Silvania kert**, szlogen: „Szakértelemmel, szívvel.” |
| „Nem szeretne e-mailezni, telefonszám kell mindenhol” | Az ajánlatkérő űrlap, a fotófeltöltés, az admin, az e-mail-küldés és az adatbázis **kikerült**. Minden cselekvésre ösztönző gomb hívás. A szám a fejlécben (asztali), állandó alsó sávban (mobil), a nyitóképen, minden oldal alján és a láblécben szerepel. |
| Két szolgáltatáscsoport, a Kertépítés külön menüpont | „Zöldterület-kezelés és kertfenntartás” (7 aloldal) és „Kertépítés” (`/kertepites`, saját menüpont). |
| Hat csempe a megadott szövegekkel | A kezdőlapon, képpel; a leírások Szilvia szövegei, többes számba téve. |
| „Ne E/1” | Minden szöveg többes szám első személyű; teszt őrzi. „Hol dolgozom” → „Hol dolgozunk”, „Rólam” → „Rólunk”. |
| „Minden esetben megnézem a munkát!” | Kiemelt lépés a kezdőlapon és a kapcsolat oldalon („Megnézzük a helyszínt”), a GYIK-ben is. |
| „Sokat kell gördíteni, szét van húzva” | Tömörebb szakaszok, kisebb címsorok: a mobil kezdőlap magassága kb. 8300 → 4800 képpont. |
| „Betűtípus” | Outfit (címsorok) + Instrument Sans (szöveg) + Caveat (kézírásos kiemelés) – a mintaképek hangulata szerint. |
| Kertészeti naptár (tetszett a megrendelőnek) | A kezdőlapon a teljes év látszik hónapról hónapra, az aktuális hónap kiemelve és elöl; mobilon oldalra lapozható, így nem nyújtja a lapot. |
| Térkép: 30 km-es körzet, valósághű Balaton | Méretarányos „kertész-térkép” valós koordinátákból: levélkoszorú jelöli Keszthely kb. 30 km-es körzetét; a domborzatot fák és tanúhegyek jelzik; a tó nyugati medencéjének partvonala kézzel felvett partpontokból áll; egységes feliratok. |
| „Jó tudni!” doboz | Minden szolgáltatásoldalon. |
| „Honlapról kattintással a Facebookra” | Előkészítve: a `social.facebook` kitöltése után megjelenik (a cím még nincs meg). |
| Képek | A kapott képek gépi (AI) képek: **hangulatképként**, „illusztráció” jelöléssel szerepelnek, referenciaként nem. |
| Állítások | „Közel 20 év tapasztalat”, „szakirányú végzettség”: a megrendelő megerősítette, hogy igazak. |

Nyitva maradt: az Excelben kérdőjellel jelölt tételek („meglévő kertek átalakítása”, „kertépítési munkák”)
nem kerültek fel; az impresszumba jogszabály szerint kell e-mail-cím (lásd `docs/ELESITES.md`).

**Mobil hívósáv a fejléc helyett:** 320 képpont szélesen a logó mellett nem fér el olvashatóan a teljes szám,
ezért mobilon a fejlécben hívás-ikon van, a teljes szám pedig az állandó alsó sávban.

## 3. Oldalszerkezet

- **Áttekintő oldal + önálló szolgáltatásoldalak.** Mindegyik külön keresési szándékot szolgál ki („fűnyírás
  Keszthely”, „sövénynyírás Keszthely”), saját tartalommal: mit tartalmaz, mikor időszerű, jó tudni, kérdések.
- **Nincs településenkénti másolt landing oldal.** Egy tartalmas „Hol dolgozunk” oldal van, településenként saját
  szakasszal. Külön oldal akkor indokolt, ha lesz mögé valódi helyi tartalom – különben a Google ajtóoldalnak tekintené.
- **Referenciák:** amíg nincs valódi fotó, az oldal nincs a menüben, a sitemapben, és `noindex`.
- **Régi címek átirányítva:** `/ajanlatkeres` → `/kapcsolat`, `/rolam` → `/rolunk`.

## 4. Technikai döntések

- **Nincs adatbázis és személyesadat-kezelés a szerveren.** Kevesebb költség, kevesebb jogi teher, nincs mit feltörni.
- **Mérés naplósorból** (`/api/esemeny`): telefonkattintás, Facebook-kattintás, szolgáltatásoldal-megtekintés –
  süti és azonosító nélkül.
- **Noindex, amíg nincs engedély** (`PUBLIC_INDEXING`), opcionális jelszavas előnézet, szigorú biztonsági fejlécek.
- **Nincs nonce-alapú CSP:** minden oldal dinamikus renderelését kényszerítené; felhasználótól származó tartalom nincs.
- **A fejléc nem kaphat `backdrop-filter`-t** – a benne lévő rögzített mobilmenü viszonyítási kerete lenne.
- A korábbi űrlapos változat a git-előzményekben megvan (`f290405`), ha később mégis kellene.
