import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { boundedArray, boundedRecord } from "./zod-bounded";

describe("korlátos gyűjtemények (GHSA-mrhx-c7xc-m3w5)", () => {
  it("túl hosszú tömb: egyetlen hiba, az elemek nem dolgozódnak fel", () => {
    const r = boundedArray(z.string(), 10).safeParse(Array.from({ length: 20_000 }, () => 1));
    expect(r.success).toBe(false);
    expect(r.error!.issues).toHaveLength(1);
    expect(r.error!.issues[0]).toMatchObject({ code: "too_big", maximum: 10 });
  });
  it("a régi forma (z.array().max()) ugyanerre minden elemhez hibát gyűjt – ezért tilos", () => {
    const r = z.array(z.string()).max(10).safeParse(Array.from({ length: 2_000 }, () => 1));
    expect(r.error!.issues.length).toBeGreaterThan(1_000);
  });
  it("korláton belül ugyanúgy validál, mint a z.array", () => {
    expect(boundedArray(z.string(), 3).parse(["a", "b"])).toEqual(["a", "b"]);
    expect(boundedArray(z.string(), 3).safeParse(["a", 1]).success).toBe(false);
    expect(boundedArray(z.string(), 3).safeParse("nem tömb").success).toBe(false);
    expect(boundedArray(z.string(), 3).default([]).parse(undefined)).toEqual([]);
  });
  it("túl sok kulcsú rekord: egyetlen hiba", () => {
    const big = Object.fromEntries(Array.from({ length: 5_000 }, (_, i) => [`k${i}`, "x"]));
    const r = boundedRecord(z.boolean(), 20).safeParse(big);
    expect(r.error!.issues).toHaveLength(1);
    expect(boundedRecord(z.boolean(), 20).parse({ a: true })).toEqual({ a: true });
  });
  it("a src/ alatt nincs nyers z.array( / z.record( (csak a korlátos segédeken át)", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = path.join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) && !p.endsWith(path.join("lib", "zod-bounded.ts")))
          readFileSync(p, "utf8").split("\n").forEach((l, i) => { if (/\bz\.(array|record)\(/.test(l) && !/\.pipe\(z\.array\(/.test(l)) offenders.push(`${p}:${i + 1}`); });
      }
    };
    walk("src");
    expect(offenders).toEqual([]);
  });
});
