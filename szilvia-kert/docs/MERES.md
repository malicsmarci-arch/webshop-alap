# Mérési terv

Két réteg van; egyik sem tartalmaz kitalált azonosítót.

## 1. Saját, névtelen számláló (mindig fut)

`POST /api/esemeny` → `SiteEvent` tábla. **Nem tárol sütit, IP-címet, munkamenet- vagy látogatóazonosítót**
(a kérésfékező is csak az IP visszafejthetetlen kivonatát tartja, legfeljebb egy óráig), csak az
esemény nevét, az oldal útvonalát és egy rövid részletet. Az elmúlt 30 nap összesítése az `/admin` alján látszik.

| Esemény | Mikor | Részlet |
|---|---|---|
| `quote_cta_click` | kattintás bármely „Ajánlatot kérek” gombra | hol volt a gomb (`hero`, `fejlec`, `mobil-sav`, `zaro-cta`…) |
| `quote_open` | az ajánlatkérő megnyitása | előre kijelölt munka, ha volt |
| `quote_start` | az első mező kitöltése | – |
| `quote_step` | továbblépés | a lépés száma |
| `photo_upload` | sikeres fotófeltöltés | – |
| `quote_submit` | sikeres elküldés (szerveroldalon rögzítve, nem hamisítható a böngészőből) | fotóval / fotó nélkül |
| `phone_click` | kattintás telefonszámra | hol volt |
| `email_click` | kattintás e-mail-címre | hol volt |
| `service_view` | szolgáltatásoldal megnyitása | melyik |

A gombok helyét a `data-track-place` attribútum adja; új szakasznál elég ezt megadni.

## 2. Google Analytics 4 (opcionális)

Bekapcsolás: `NEXT_PUBLIC_GA4_ID` megadása a build során. Ekkor – és csak ekkor – megjelenik egy hozzájárulás-kérő
sáv; a GA szkript **kizárólag elfogadás után** töltődik be, a CSP is csak ekkor engedi. Consent Mode v2: a hirdetési
célú tárolás és jelek mindig tiltva maradnak, csak a látogatottságmérés engedélyezett. A döntés az adatkezelési
oldalon („Mérési hozzájárulás módosítása”) bármikor megváltoztatható; visszavonáskor a GA-sütik törlődnek. Azonosító nélkül nincs külső
kérés és nincs sáv. GA4-ben konverzióként megjelölendő: `generate_lead` (elküldött ajánlatkérés), `phone_click`.

| Saját esemény | GA4-név |
|---|---|
| `quote_submit` | `generate_lead` |
| `quote_start` | `form_start` |
| `service_view` | `view_item` |
| a többi | azonos néven |

## Ami Szilviától / az üzemeltetőtől kell

- GA4 mérési azonosító (ha kér Google-mérést) és Google Search Console-hozzáférés a domainhez.
- Google Cégprofil – a helyi keresésekben ez a legerősebb tényező, a weboldaltól függetlenül is.
