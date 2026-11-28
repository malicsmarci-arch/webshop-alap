# Élesítés előtti ellenőrzőlista

> A platform **nincs élesítve**. Az alábbi pontok mindegyike szükséges a nyilvános induláshoz.
> Jelölés: ☐ nyitott · ◐ előkészítve (kód kész, adat/szerződés hiányzik)

## Jogi és üzleti
- ☐ Boltnév védjegyjogi ellenőrzése (SZTNH, EUIPO, cégnév-ütközés), domain regisztrációja; név és domain beírása a `src/config/brand.ts`-be
- ☐ Cégadatok (név, székhely, adószám, cégjegyzékszám, elérhetőségek) – `src/config/brand.ts`, lábléc, `Organization/LocalBusiness` schema csak ezután
- ☐ ÁSZF jogász által (fogyasztói elállás és **kivételei** – pl. méretre készült vagy felbontott higiéniai termék –, szavatosság, jótállás, szállítás, panaszkezelés, békéltető testület) – a seedben csak SABLON
- ☐ Adatkezelési tájékoztató (GDPR): célok, jogalapok, megőrzés, adatfeldolgozók (fizetés, számlázás, e-mail, fuvar, tárhely, analitika)
- ☐ Süti-tájékoztató, hozzájáruláskezelés (Consent Mode v2, ha GA4/Ads)
- ☐ Valós beszállítói/nagyker szerződések, árlisták, készletadatok; **a demóadatok törlése** (`isDemo = true` rekordok)
- ☐ Termékadatok a gyártótól/beszállítótól: méretek, anyag, használati és gondozási útmutató, megfelelőségi dokumentumok (pl. CE-jelölésű termékeknél nyilatkozat, vegyi anyagnál biztonsági adatlap, kozmetikumnál CPNP/felelős személy, élelmiszernél jelölési szabályok)
- ☐ Valódi termékfotók feltöltése (admin › termék › Képek) a helyőrzők helyett
- ☐ Szállítási tarifák a fuvarozói szerződések alapján (`ShippingRate`, a DEMÓ tarifák törlése)

## Integrációk
- ◐ Fizetés: Barion adapter kész (kikapcsolva) – szerződés, sandbox-próba, éles kulcs titokkezelőben, `LIVE_PROVIDERS` jóváhagyás
- ◐ Számlázás: Számlázz.hu adapter kész (kikapcsolva) – fiók, Számla Agent kulcs, NAV Online Számla kapcsolat
- ◐ Tranzakciós e-mail: Brevo adapter kész (kikapcsolva) – SPF/DKIM/DMARC, sablonok jogi ellenőrzése
- ◐ Fuvarozó: csomagpont-szolgáltató (pl. Foxpost, Packeta, GLS) és futár szerződés; **csomagpont-választó** a pénztárban, címke/követés adapter
- ☐ GA4 / Google Ads / Merchant Center / Search Console fiókok, hozzájárulás-alapú bekapcsolás

## Technikai
- ☐ Tárhely (EU régió), menedzselt PostgreSQL napi mentéssel és visszaállítási próbával
- ☐ Fájltárolás: `storage/` helyett objektumtároló (S3-kompatibilis, privát bucket, aláírt URL-ek)
- ☐ Titkok: `SESSION_SECRET`, `PAYMENT_WEBHOOK_SECRET` stb. titokkezelőben, rotációs terv
- ☐ `PUBLIC_INDEXING=true` **csak** a nyilvános indulás napján; előtte minden környezet noindex
- ☐ Rate limiting közös tárral (Redis/WAF) – a jelenlegi belépési fékezés folyamaton belüli
- ☐ CSP fejléc felülvizsgálata, ha külső szkript (pl. csomagpont-térkép, GA4) kerül be
- ☐ Hibakövetés és naplózás (pl. Sentry), uptime-monitor (`/api/health`)
- ☐ `prisma migrate deploy` a CI/CD-ben; seed **nem** futhat élesben (a seed ezt tiltja)
- ☐ Teljesítménymérés éles buildön (Lighthouse/Core Web Vitals), képek CDN-ről, ha valós fotók kerülnek be
- ☐ Biztonsági átvilágítás / külső penteszt
- ☐ Admin felhasználók: demófiókok törlése, erős jelszavak, 2FA bevezetése (ajánlott)

## Tartalom és SEO
- ☐ Valós termékfotók (és a procedurális illusztrációk kiváltása vagy megtartása illusztrációként)
- ☐ Kategória- és útmutató-szövegek szakmai lektorálása; csak valós referenciák (engedéllyel) és valós vélemények
- ☐ Product schema csak valós ár/készlet esetén; `LocalBusiness` csak valós címmel
- ☐ 301 átirányítások (ha korábbi oldal létezik), hreflang (többnyelvűség esetén)
