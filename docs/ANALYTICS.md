# Eseménymérési terv

Minden esemény **első feles** naplóba kerül (`AnalyticsEvent`, `isTest = true` fejlesztésben) anonim
munkamenet-azonosítóval. GA4 felé (`window.dataLayer`) csak **analitikai hozzájárulás** és beállított
`NEXT_PUBLIC_GA4_ID` esetén megy adat. Személyes adatot (név, e-mail, telefon) eseményparaméterbe nem teszünk.

| Esemény | Hol keletkezik | Fő paraméterek | GA4 megfelelő | Google Ads konverzió |
|---|---|---|---|---|
| `product_view` | termékoldal (szerver + kliens) | `slug`, `value`, `currency` | `view_item` | – |
| `add_to_cart` | kosárba tétel (termékoldal, kártya, gyorsrendelés) | `variantId`, `quantity`, `source` | `add_to_cart` | másodlagos |
| `begin_checkout` | pénztár megnyitása | `value`, `currency` | `begin_checkout` | – |
| `purchase_placed` | rendelés rögzítése | `order`, `value`, `status` | – (belső) | – |
| `purchase` | sikeres fizetés (webhook után) | `order`, `value`, `currency` | `purchase` | **elsődleges** |
| `b2b_registration` | partnerregisztráció | `type` | `sign_up` | másodlagos |

A konverziós tölcsér az adminban (`/admin/marketing`) a naplóból számolódik.

## Későbbi integráció

- **GA4**: Measurement ID + Consent Mode v2; a `track()` már GA4-kompatibilis neveket használ.
- **Google Ads**: konverziós címke a `purchase` (elsődleges) és a `b2b_registration` (másodlagos) eseményre.
- **Merchant Center**: termékfeed a `GET /api/v1/products` alapján (GTIN mező a variánson előkészítve) – csak valós ár/készlet esetén.
- **Search Console**: domain-ellenőrzés az éles domainen; sitemap: `/sitemap.xml`.
