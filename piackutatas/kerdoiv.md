# Tacskós gazdikérdőív: útmutató

**Cél:** kiderüljön, valódi gond-e a rosszul álló kutyaruha, és adnak-e a gazdik ennyi pénzt egy darabért. A jelentés 2. kapujához tartozik.

## Így lesz belőle Google-űrlap

1. Nyisd meg a [script.google.com](https://script.google.com) oldalt, és hozz létre új projektet.
2. Másold be a [kerdoiv.gs](kerdoiv.gs) teljes tartalmát az ott lévő kód helyére.
3. Az elején írd be az adatkezelő nevét és egy kapcsolattartó e-mail-címet. Ezek a kitöltőknek látszani fognak.
4. Válaszd ki az `urlapokLetrehozasa` függvényt, futtasd, és engedélyezd a hozzáférést. A linkek a végrehajtási naplóban lesznek.
5. Megosztás előtt töltsd ki háromszor: ruhát vett gazdiként, ruhát nem vett gazdiként és „nincs tacskóm” válasszal. Utána töröld a próbaválaszokat.

Csak egyszer futtasd, mert minden futás új űrlapokat készít. Két űrlap lesz: a névtelen kérdőív, és külön a jelentkezés próbára vagy beszélgetésre, hogy a nevek ne kapcsolódjanak a válaszokhoz.

## A kérdések

| # | Kérdés | Ki látja? | Mire jó? |
|---|---|---|---|
| 1 | Van jelenleg tacskód vagy tacskó keveréked? | Mindenki | Szűrés, „nem” után vége |
| 2 | Milyen méretű a tacsid? | Gazdik | Melyik méretet gyártsátok először |
| 3 | Körülbelül hány kiló? | Gazdik | Mérettábla |
| 4 | Mit vettél az elmúlt 12 hónapban? | Gazdik | Valódi kereslet termékenként |
| 5 | Hol szoktál ilyesmit venni? | Gazdik | Versenytársak |
| 6 | Vettél már valaha kutyaruhát a tacsidnak? | Gazdik | Elágazás |
| 7 | **Mennyibe került a legdrágább?** | Ruhát vettek | **2. küszöb** |
| 8 | **Előfordult, hogy a mérete vagy szabása nem volt jó?** | Ruhát vettek | **1. küszöb** |
| 9 | Mi nem stimmelt? | Ruhát vettek | Szabásminta |
| 10 | Mi lett a rosszul álló ruhával? | Ruhát vettek | Mennyire fontos a csere |
| 11 | Melyik márkától vettél, melyik vált be? | Ruhát vettek (nem kötelező) | Versenytársak |
| 12 | Mi a fő oka, hogy eddig nem vettél ruhát? | Ruhát nem vettek | Elérhetők-e egyáltalán |
| 13 | Mi volt a legbosszantóbb a legutóbbi vásárlásban? | Gazdik (nem kötelező) | A gazdik saját szavai a hirdetésekhez |
| 14 | Mi a legfontosabb a viselhető dolgoknál? (max. 3) | Gazdik | Üzenet |
| 15 | Mi a legtöbb, amit egy jól álló esőkabátért kifizetnél? | Gazdik | Csak tájékoztató ársáv |
| 16 | Hol találkozol más tacskósokkal? | Gazdik | Csatornák |
| 17 | Honnan jutottál el a kérdőívhez? | Gazdik | Mennyire egyoldalú a minta |

A válaszlehetőségek a scriptben vannak.

## Poszt a csoportokba

> Sziasztok! 🐾 Tacskós gazdikat kérdezünk arról, mit vesznek a kutyájuknak, mi válik be, és mi nem. Egy tacskós vállalkozás ötletén dolgozunk, és előbb a gazdikat szeretnénk megérteni. A kérdőív névtelen, kb. 4 perc: [LINK]
> Az összesített eredményt szívesen megosztjuk itt a csoportban. Köszönjük!

- Előbb kérjetek engedélyt az adminoktól.
- **Ne írjátok le a kabátötletet**, se a posztban, se kommentben, mert eltolja a válaszokat.
- Több csoportból és személyesen, sétákon is gyűjtsetek. Saját ismerősökből legfeljebb 20–30 kitöltő legyen.

## Kiértékelés

Futtasd a `kiertekeles` függvényt, a két arány a naplóban jelenik meg. A küszöbök a mi javaslataink.

| Mérőszám | Miből számoljuk? | Tovább | Megállás |
|---|---|---|---|
| Volt méretgondja (8.) | A ruhát már vett gazdikból | legalább 40% | 20% alatt |
| Adott már legalább 12 000 Ft-ot (7.) | Az összes tacskós gazdiból | legalább 30% | 20% alatt |

- **Tovább** csak akkor, ha mindkettő megvan. **Megállás**, ha bármelyik 20% alatti. A köztes eredménynél az interjúk alapján módosítsatok az ötleten.
- **Minimum:** 150 tacskós kitöltő, és közülük 80 olyan, aki vett már ruhát.
- **Pontatlanság:** 150 válasznál a mért arány véletlenül is kb. 8, 80 válasznál kb. 11 százalékponttal eltérhet. A küszöb közelében gyűjtsetek még válaszokat.
- **A minta kedvezőbb a valóságnál:** a csoportokban a lelkesebb gazdik vannak, ezért az eredmény inkább felső becslés.
- **A 15. kérdésre ne építsetek árat.** Az számít, mennyit fizettek már ki; a valódi próba az előrendelés.

## 20 perces interjú (20 gazdi)

1. Mesélj a tacsidról! Milyen egy átlagos napotok?
2. Mit vettél neki legutóbb? Mesélj végig, hogyan zajlott!
3. Hogyan döntötted el, melyik méretet vedd?
4. Volt, hogy valami nem volt jó rá? Mit csináltál vele, mennyibe került ez neked?
5. Mit próbáltál már ki erre a gondra?
6. Megmutatnád, mit hord most? Mit szeretsz benne, mit nem?
7. Kit kérdezel meg, mielőtt veszel neki valamit?
8. Van valami, amit kihagytam, pedig fontos?

Ne mutassátok be az ötletet a végéig, és múltbeli esetekről kérdezzetek, ne arról, hogy „megvenné-e”. Az interjúalanyokat ne számoljátok bele a kérdőív arányaiba.
