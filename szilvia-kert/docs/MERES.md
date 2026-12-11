# Mérési terv

Az oldal egyetlen célja a **telefonhívás**. Ezt mérjük.

## 1. Saját, névtelen számláló (mindig fut)

A böngésző a `/api/esemeny` címre küld egy rövid jelzést; a szerver ebből **naplósort** ír (nincs adatbázis,
nincs süti, nincs IP-cím vagy egyéni azonosító a sorban).

| Esemény | Mikor | Részlet |
| --- | --- | --- |
| `phone_click` | valaki a telefonszámra koppint | melyik helyről (fejléc, mobil sáv, kapcsolat, lábléc…) |
| `facebook_click` | Facebook-linkre kattintás | – |
| `service_view` | szolgáltatásoldal megnyitása | melyik szolgáltatás |

A számok a tárhely naplójából olvashatók ki (pl. Railway: Logs, szűrés `phone_click`-re).
Korlát: a koppintás nem azonos a tényleges hívással, asztali gépen pedig sokan csak leolvassák a számot.
A legmegbízhatóbb mérés ezért az, ha Szilvia megkérdezi a telefonálót, hol találta meg.

## 2. Google Analytics 4 (opcionális)

A `NEXT_PUBLIC_GA4_ID` megadásával kapcsolható be. Csak a látogató hozzájárulása után tölt be; ugyanezeket az
eseményeket küldi. Bekapcsolásakor az adatkezelési tájékoztatót ki kell egészíteni.

## Ami Szilviától kell

- Döntés: kell-e GA4, vagy elég a naplóalapú számláló.
- Google Cégprofil (Google Térkép): helyi szolgáltatónál ez hozza a legtöbb hívást, és saját hívásstatisztikája van.
