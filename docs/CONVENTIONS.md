# Fejlesztési konvenciók

Ez a dokumentum minden fejlesztőre (és párhuzamosan dolgozó fejlesztői ágensre) kötelező.

## Stack

Next.js 15 (App Router, Server Components, Server Actions) · React 19 · TypeScript (strict) ·
Prisma 6 + PostgreSQL 16 · Tailwind CSS 4 (tokenek: `src/app/globals.css` `@theme`) · Zod ·
Vitest (unit + integration) · Playwright (e2e) · lucide-react ikonok.

## Rétegek (függőségi irány felülről lefelé)

```
src/app/**                 – oldalak, layoutok, Server Actions (`actions.ts`), Route Handlerek (api/)
src/components/**          – UI komponensek (ui/ = designrendszer alapelemek)
src/server/services/**     – adatbázis-szolgáltatások (Prisma), üzleti folyamatok
src/server/auth/**         – munkamenet, jogosultság-őrök
src/integrations/**        – külső szolgáltatók interfészei + mock implementációk
src/domain/**              – TISZTA üzleti logika (nincs I/O, nincs Prisma, nincs Next) + unit tesztek
```

- **Doménlogika** (számítás, állapotgép, validálás) a `src/domain`-be kerül, unit teszttel.
- **Szolgáltatások** az aktort / partner-azonosítót **paraméterként** kapják (pl. `actorId`, `businessAccountId`),
  így cookie nélkül integrációs tesztből hívhatók. A cookie/munkamenet olvasása az actionök dolga.
- **Server Action minta** (`src/app/<terület>/.../actions.ts`):

```ts
"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/server/auth/guards";
import { safe, type ActionResult } from "@/server/errors";
import { audit } from "@/server/audit";

const schema = z.object({ /* ... */ });

export async function updateSomething(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("products:write");      // 1. jogosultság – MINDIG első
    const data = schema.parse(Object.fromEntries(form));     // 2. validálás
    // 3. szolgáltatás hívása; 4. audit() minden admin-módosításnál
    await audit({ actorId: user.id, action: "product.update", entityType: "Product", entityId: data.id, before, after });
    revalidatePath("/admin/termekek");
  }, "Mentve.");
}
```

- Kliens űrlap: `useActionState(action, null)`; hibák: `state.ok === false` → `state.error`, `state.fieldErrors`.
- **Jogosultság**: admin oldal Server Componentjében is `await requireStaff("<perm>")` (a layout csak belépést néz).
  A jogosultságok listája: `src/domain/auth/permissions.ts`. Partneri oldalon `requirePartner(action)`, és **minden
  lekérdezés** `where: { businessAccountId: ctx.businessAccountId }` szűrővel – más partner adata soha nem jöhet vissza.
- **Hibák**: `UserError` (felhasználónak szóló üzenet), `NotFoundError`, `ForbiddenError`. Belső hibaüzenet nem szivároghat ki.
- **Bizonylatszám**: `nextNumber("PREFIX", tx)` – előtagok a `BRAND.documents`-ben (`WEB` rendelés, `RMA` visszáru), évenként induló sorszámmal.
- **Készletmozgás** csak a `src/server/services/inventory.ts` függvényein keresztül.
- **E-mail** csak `sendTemplated()`-del (dev-outbox: semmit nem küld ki).

## Üzleti tilalmak (kötelező)

- Nem találunk ki valós árat, készletet, díjat, értékelést, referenciát, tanúsítványt. Minden demóadat `isDemo` / „DEMÓ” jelölésű.
- Igazolást igénylő marketingállítás („allergiamentes”, „gyógyít”, „klinikailag igazolt”, „vegán” …) igazolás nélkül nem menthető – termékszövegben és tartalomoldalon sem (`src/domain/catalog/claims.ts`).
- Szállítási díj tarifa nélkül nem számolható → egyedi ajánlat.

## UI

- Magyar nyelvű felület, magyar formátumok (`formatHuf`, `formatDate` – `src/lib/format.ts`).
- Alapelemek: `src/components/ui/*` (Button/ButtonLink, Badge/DemoBadge, Card, Input/Select/Textarea/Field/Checkbox,
  Notice, PageHeader, Breadcrumbs, Price, Stat, Table, EmptyState, Stepper). Új alapelemet csak indokolt esetben.
- Akadálymentesség: minden űrlapmezőhöz `<label>` (a `Field` komponens), gombok szöveggel vagy `aria-label`-lel,
  státusz nem csak színnel, fókusz látható, táblázatok `<th>`-val.
- Mobilon is használható (admin táblázatok vízszintesen görgethetők a `Table` komponensben).

## Tesztelés

- Unit: `src/**/*.test.ts` (`pnpm test:unit`). Integráció: `tests/integration/*.test.ts` (`pnpm test:integration`) – valódi
  tesztadatbázison (`webshop_test`), amit a global setup migrál és demó seeddel tölt. Segédek: `tests/integration/helpers.ts`.
- `next/headers`-t használó modulnál a tesztben: `vi.mock("next/headers", ...)` (lásd `checkout.test.ts`).
- E2E: `tests/e2e/*.spec.ts` (Playwright).
