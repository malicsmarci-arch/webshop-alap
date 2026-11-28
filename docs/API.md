# API dokumentáció

A felület nagy része **Server Actionökön** keresztül kommunikál (típusos, CSRF-védett POST, Next.js által kezelt).
Az alábbi REST végpontok a külső / aszinkron / beágyazható felhasználásra szolgálnak. Minden válasz JSON,
hiba esetén `{ "error": "<magyar nyelvű üzenet>" }` a megfelelő HTTP-státusszal (400 validáció, 401/403 jogosultság,
404 nem található, 500 belső hiba – belső részletek nélkül).

## Nyilvános (v1)

### `GET /api/v1/products`
Csak olvasható katalógus, lapozva. Query: `category` (slug), `q` (keresés), `page`, `limit` (alapértelmezés 50, legfeljebb 100).
```json
{ "data": [{ "slug": "keramia-bogre-3dl", "sku": "MB-MUG", "name": "...", "brand": "...", "category": "bogrek-es-poharak", "isDemo": true,
  "variants": [{ "id": "...", "sku": "MB-MUG-001", "name": "#001 Cherry Red", "colorHex": "#B0172B", "priceNet": 2990, "vatRate": 27, "currency": "HUF", "inStock": true, "isAvailable": true }] }],
  "meta": { "count": 10, "total": 10, "page": 1, "pageSize": 50, "pageCount": 1, "maxPageSize": 100, "note": "DEMÓ adatok – fejlesztői környezet" } }
```
Bekerülési árat, pontos készletszámot nem ad ki.

### `GET /api/health`
`{ status, database, mode, integrations }` – 503, ha az adatbázis nem érhető el.

## Munkamenethez kötött

| Végpont | Leírás | Jogosultság |
|---|---|---|
| `POST /api/uploads` | multipart `file`, `purpose` (`PRODUCT_IMAGE` / `DOCUMENT`). Válasz: `{ id, url, width, height }`. Kép: JPEG/PNG/WebP, max 10 MB, WebP-re újrakódolva (EXIF törölve). | csak munkatárs: termékkép `products:write`, dokumentum `products:write` vagy `partners:approve` |
| `GET /api/uploads/:id` | termékkép: nyilvános (gyorsítótárazható); dokumentum: privát | dokumentum: feltöltő, `products:read` / `partners:read` jogú munkatárs vagy az érintett partnercég; egyébként 404 |
| `POST /api/analytics` | `{ name, params?, sessionId?, path? }` – csak a mérési terv eseménynevei; max 4 KB | nyilvános |

## Szolgáltatói webhook

### `POST /api/payments/webhook/mock`
Fejléc: `x-mock-signature: hex(HMAC-SHA256(PAYMENT_WEBHOOK_SECRET, body))`. Törzs: `{ "providerRef": "MOCK-…", "status": "SUCCEEDED|FAILED|CANCELLED" }`.
Idempotens: már sikeres fizetést nem dolgoz fel újra. Hibás aláírás: `400`.

## Server Actionök (belső)

| Modul | Fájl | Fő műveletek |
|---|---|---|
| Hitelesítés | `src/app/actions/auth.ts` | belépés, regisztráció, kilépés |
| Kosár, pénztár | `src/app/actions/cart.ts` | kosárba tétel, mennyiség, kupon, szállítási előnézet, rendelés leadása |
| Fizetés | `src/app/actions/payment.ts` | mock fizetés szimulálása (aláírt webhook-úton), újrafizetés |
| Admin, partner, fiók | `src/app/admin/**/actions.ts`, `src/app/partner/**`, `src/app/(shop)/fiokom/**` | minden action első lépése a jogosultság-ellenőrzés |
