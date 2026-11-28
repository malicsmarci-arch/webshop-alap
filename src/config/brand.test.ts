import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { BRAND, DIVISIONS, DIVISION_ORDER, divisionName, storageKey } from "./brand";

const ROOT = path.resolve(import.meta.dirname, "../..");

function walk(dir: string, exts: string[], out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, exts, out);
    else if (exts.some((e) => p.endsWith(e))) out.push(p);
  }
  return out;
}

describe("márkakonfiguráció", () => {
  it("két üzletág (webshop + partnerprogram), egyedi útvonallal és almárkanévvel", () => {
    expect(DIVISION_ORDER).toEqual(["shop", "pro"]);
    expect(new Set(DIVISION_ORDER.map((k) => DIVISIONS[k].href)).size).toBe(2);
    expect(divisionName("pro")).toBe(`${BRAND.name} Pro`);
    expect(storageKey("session")).toBe(`${BRAND.storagePrefix}_session`);
  });

  it("az alapcsomag nem hivatkozik az eredeti projektre (forrás, seed, tesztek, szkriptek)", () => {
    const files = [
      ...walk(path.join(ROOT, "src"), [".ts", ".tsx", ".css"]),
      ...walk(path.join(ROOT, "prisma"), [".ts", ".prisma", ".sql"]),
      ...walk(path.join(ROOT, "tests"), [".ts", ".cjs"]),
      ...walk(path.join(ROOT, "scripts"), [".ts", ".sh"]),
    ];
    const old = new RegExp([["vare", "lis"].join(""), ["falp", "anel"].join("")].join("|"), "i");
    const hits = files.filter((f) => old.test(readFileSync(f, "utf8"))).map((f) => path.relative(ROOT, f));
    expect(hits).toEqual([]);
  });

  it("a márkanév nincs beégetve a központi konfiguráción kívül (src)", () => {
    const allowed = new Set([path.join(ROOT, "src/config/brand.ts"), path.join(ROOT, "src/config/brand.test.ts")]);
    const name = new RegExp(BRAND.name, "i");
    const hits = walk(path.join(ROOT, "src"), [".ts", ".tsx"]).filter((f) => !allowed.has(f) && name.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });

  it("az ikon létezik, a cikkszám-előtag rövid nagybetűs kód", () => {
    expect(existsSync(path.join(ROOT, "src/app/icon.svg"))).toBe(true);
    expect(BRAND.skuPrefix).toMatch(/^[A-Z]{2,4}$/);
  });
});
