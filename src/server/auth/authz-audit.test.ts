/**
 * JOGOSULTSÁGI AUDIT (statikus) – minden védett oldal és szerverművelet a
 * megfelelő őrrel kezdődik. Új oldal/action hozzáadásakor a teszt jelez, ha az őr hiányzik.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const APP = path.join(ROOT, "src/app");

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const rel = (p: string) => path.relative(ROOT, p);
const files = walk(APP);

/** Az exportált szerverfüggvények törzsei (a következő exportig). */
function exportedFunctions(src: string): Array<{ name: string; body: string }> {
  const re = /export (?:async function (\w+)|const (\w+)\s*=)/g;
  const marks = [...src.matchAll(re)].map((m) => ({ name: m[1] ?? m[2], index: m.index! }));
  return marks.map((m, i) => ({ name: m.name, body: src.slice(m.index, marks[i + 1]?.index ?? src.length) }));
}

describe("jogosultsági audit – admin", () => {
  const STAFF_GUARD = /requireStaff\(|requireStaffSession\(|staffAction\(|assertStaffPerm\(/;
  it("minden admin oldal munkatársi jogosultságot ellenőriz (vagy csak átirányít)", () => {
    const pages = files.filter((f) => f.startsWith(path.join(APP, "admin")) && f.endsWith("page.tsx"));
    expect(pages.length).toBeGreaterThan(20);
    const missing = pages.filter((f) => {
      const s = readFileSync(f, "utf8");
      return !STAFF_GUARD.test(s) && !/^\s*redirect\(/m.test(s);
    });
    expect(missing.map(rel)).toEqual([]);
  });
  it("minden admin szerverművelet jogosultság-ellenőrzéssel indul", () => {
    const actions = files.filter((f) => f.startsWith(path.join(APP, "admin")) && /actions\.ts$/.test(f));
    const missing: string[] = [];
    for (const f of actions)
      for (const fn of exportedFunctions(readFileSync(f, "utf8"))) if (!STAFF_GUARD.test(fn.body)) missing.push(`${rel(f)}#${fn.name}`);
    expect(missing).toEqual([]);
  });
});

describe("jogosultsági audit – B2B partner", () => {
  it("minden partneri oldal partneri kontextusból (jóváhagyott céghez kötve) dolgozik", () => {
    const pages = files.filter((f) => f.startsWith(path.join(APP, "partner")) && f.endsWith("page.tsx"));
    const missing = pages.filter((f) => !/partnerPageContext\(|requirePartner\(/.test(readFileSync(f, "utf8")));
    expect(missing.map(rel)).toEqual([]);
  });
  it("minden partneri szerverművelet requirePartner-rel indul", () => {
    const missing: string[] = [];
    for (const f of files.filter((x) => x.startsWith(path.join(APP, "partner")) && /actions\.ts$/.test(x)))
      for (const fn of exportedFunctions(readFileSync(f, "utf8"))) if (!/requirePartner\(/.test(fn.body)) missing.push(`${rel(f)}#${fn.name}`);
    expect(missing).toEqual([]);
  });
});

describe("jogosultsági audit – ügyfélfiók és API", () => {
  it("minden fiók-oldal és -action belépést ellenőriz", () => {
    const dir = path.join(APP, "(shop)/fiokom");
    const missing = files.filter((f) => f.startsWith(dir) && /(page\.tsx|actions\.ts)$/.test(f)).filter((f) => !/requireUser\(|getCurrentUser\(/.test(readFileSync(f, "utf8")));
    expect(missing.map(rel)).toEqual([]);
  });
  it("az API-végpontok listája ismert; a védettek ellenőrzik a felhasználót", () => {
    const routes = files.filter((f) => f.startsWith(path.join(APP, "api")) && f.endsWith("route.ts")).map(rel).sort();
    const PUBLIC = new Set([
      "src/app/api/health/route.ts", // állapot, adat nélkül
      "src/app/api/v1/products/route.ts", // nyilvános katalógus (bekerülési ár nélkül)
      "src/app/api/analytics/route.ts", // anonim eseménynapló, 4 kB korlát
      "src/app/api/payments/webhook/mock/route.ts", // HMAC-aláírt, élesben 404
      "src/app/api/payments/webhook/barion/route.ts", // aláíratlan callback: csak ismert fizetésre, állapot szerveroldali lekérdezésből; különben 404
    ]);
    const PROTECTED = new Set(["src/app/api/uploads/route.ts", "src/app/api/uploads/[id]/route.ts", "src/app/api/fiokom/adataim/route.ts"]);
    expect(routes.filter((r) => !PUBLIC.has(r) && !PROTECTED.has(r))).toEqual([]);
    for (const r of PROTECTED) expect(readFileSync(path.join(ROOT, r), "utf8")).toMatch(/getCurrentUser\(/);
  });
});
