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

## 2. Vizuális koncepció – „balatoni kert”

- **Színek a helyből:** tiszafa-zöld (fejléc, hero), a Balaton tejes zöldeskékje (térkép), hűvös, zöldes papírfehér.
  A **kankalinsárga kizárólag a fő cselekvésé** (ajánlatkérés) – így az oldalon mindig egyértelmű, hová kell koppintani.
- **Tipográfia:** Fraunces (lágy, növényi karakterű szerif) a címekben, Instrument Sans a szövegben. Mindkettő saját
  kiszolgálású: nincs Google Fonts-hívás (gyorsabb, és adatvédelmi szempontból is tiszta). Alap betűméret 17 px.
- **Nincs stockfotó.** Az egyetlen díszítő motívum egy kódból rajzolt ág; a térkép saját SVG. Valódi fotók helye:
  portré és referenciák – amint megérkeznek, automatikusan megjelennek.
- **A jellegzetes elem a kerti naptár:** a hero mindig az aktuális hónap teendőit mutatja, lejjebb a teljes év látszik.
  Ettől az oldal egész évben aktuális, és ez érteti meg a legjobban, miért éri meg a rendszeres fenntartás.
- **Változó ritmus:** listák vonalakkal, számozás csak valódi sorrendnél (a folyamat három lépése), kevés doboz.
  Animáció csak felhasználói műveletre válaszul; `prefers-reduced-motion` tiszteletben tartva.

## 3. Oldalszerkezet

- **Hibrid szolgáltatásstruktúra:** egy áttekintő oldal + hat önálló szolgáltatásoldal. Mindegyik külön keresési
  szándékot szolgál ki („fűnyírás Keszthely”, „sövényvágás Keszthely”, „kertfenntartás Keszthely”), saját tartalommal:
  ügyfélhelyzetek, a munka tartalma, mikor időszerű, őszinte korlátok, kérdések.
- **Nincs településenkénti másolt landing oldal.** Egy tartalmas „Hol dolgozom” oldal van, településenként saját,
  eltérő szakasszal és horgonnyal. Külön oldal akkor indokolt, ha lesz mögé valódi helyi tartalom (referenciák,
  helyi munkák) – különben a Google ajtóoldalnak tekintené. A bővítés egy-egy új elem az `areas.ts`-ben.
- **A főoldal sorrendje a döntési folyamatot követi:** mit kapok és mi időszerű most → melyik az én helyzetem →
  hogyan zajlik → miért rendszeresen → eljön-e hozzám → ki ő → kérdések → cselekvés.
- **Galéria:** amíg nincs valódi kép, nincs a menüben, a sitemapben, és `noindex`. Az első képpel bekapcsol.
- **Kapcsolat = ajánlatkérés:** egy oldal (`/ajanlatkeres`); a `/kapcsolat` ide irányít.

## 4. Ajánlatkérő

- **Három lépés, nem egy hosszú űrlap.** Az első képernyő két koppintás (mit kér, milyen gyakran), a személyes adatok
  a végén vannak. Kötelező: munka, gyakoriság, település, név, telefon. Az e-mail, a kertméret, a leírás és a fotó nem.
- **Fotók:** legfeljebb 6. A böngésző feltöltés előtt 2000 px-re kicsinyíti őket (egy 12 MB-os fotóból néhány száz kB
  lesz – mobilneten ez dönt), az iPhone HEIC-képeit is JPEG-gé alakítja. Képenként külön feltöltés folyamatjelzővel,
  hibánál újrapróbálás. A szerver tartalom alapján ellenőrzi a típust, újrakódol (EXIF/GPS törlődik), privátan tárol.
- **Nem vész el érdeklődő:** a kérés előbb az adatbázisba kerül, az e-mail csak utána megy; a sikertelen értesítés
  újrapróbálkozik, és a postafiókban mindenképp látszik. A félkész kitöltést a böngészőfül megőrzi.
- **Robotok ellen** captcha helyett rejtett mező, minimális kitöltési idő és kérésfékezés – a látogatónak nulla súrlódás.
  A gyanús beküldés nem vész el: „Kéretlen” állapotban mentődik. Sikerüzenet csak mentett kéréshez (azonosítóval) jár.
- **Jogosultság:** minden admin oldal és szerverakció maga ellenőrzi a belépést; a layout ellenőrzése önmagában nem véd
  (a Next.js részleges renderelésnél kihagyhatja). Ezt a `tests/e2e/security.spec.ts` őrzi.

- **A fotófeltöltés nem megy át a middleware-en.** A Next.js a middleware-en áthaladó kérések törzsét pufferelve
  adja tovább, ami a több megabájtos feltöltéseknél szórványosan csonka törzset okozott (éles builden mérve kb. 7%).
  Ezért ez az egy útvonal kimarad a middleware-ből, és maga végzi az előnézet-védelmet és a fejléceket
  (`src/server/api-guard.ts`). A szerver a megadott mérethez képest csonka törzset elutasítja, a kliens pedig
  átmeneti hibánál egyszer magától újrapróbál.
- **Egy kitöltés = egy kérés.** A kitöltés azonosítója egyedi az adatbázisban: az újraküldés (elveszett válasz,
  dupla kattintás) a már létrejött kérés azonosítóját adja vissza, nem hoz létre másodikat.
- **A visszaigazoló levél csak rögzített szöveget tartalmaz** (se név, se település, se leírás), mert bármely megadott
  címre kimegy – szabad szöveggel a weboldal nevében lehetne másoknak üzenni.

- **Adattakarékosság:** a kérésfékező nem nyers IP-címet, hanem kulcsolt kivonatot tárol; az ajánlatkérések a
  beállított megőrzési idő után maguktól törlődnek; az űrlap csak a saját oldalunkon belüli előző útvonalat rögzíti.
- **Nincs nonce-alapú CSP.** A `script-src 'unsafe-inline'` megmaradt: a nonce minden oldal dinamikus renderelését
  kényszerítené, ami feladná a statikus kiszolgálás sebességét. Az oldalon nincs felhasználótól származó, HTML-ként
  megjelenített tartalom, a többi direktíva szigorú – ezt az árat nem éri meg megfizetni.

## 5. Tudatos egyszerűsítések

- Az admin egyetlen jelszóval védett (aláírt, 12 órás süti, próbálkozás-korlát). Több felhasználó vagy kétlépcsős
  belépés akkor kell, ha más is hozzáfér majd.
- A referenciák és szövegek fájlból jönnek, nem adminból szerkeszthetők – kevesebb hibalehetőség, gyorsabb oldal.
- Nincs blog. Akkor éri meg, ha valaki rendszeresen írja (lásd a fejlesztési javaslatokat a zárójelentésben).
