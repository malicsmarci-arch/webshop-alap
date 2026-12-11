import { describe, expect, it } from "vitest";
import { formatPhone, NAV, SITE, STRENGTHS } from "@/config/site";
import { AREAS } from "./areas";
import { CALENDAR, currentMonthIndex } from "./calendar";
import { FAQ } from "./faq";
import { GALLERY } from "./gallery";
import { GROUPS, SERVICES, serviceBySlug, serviceHref, TILES } from "./services";

/** Egyes szám első személyű igealakok – Szilvia kérése: az oldal NE így szóljon. */
const FIRST_PERSON_SINGULAR = /\b(vállalom|vagyok|dolgozom|jövök|megnézem|megírom|megmondom|elvégzem|összegyűjtöm|elszállítom|elviszem|lenyírom|visszavágom|megmetszem|kigyomlálom|gondozom|tudok adni|ültetek|jelentkezem|kérek|rólam)\b/i;

describe("vállalkozás adatai", () => {
  it("telefonszám: érvényes és helyesen formázott; e-mail-cím nincs a nyilvános adatok között", () => {
    expect(SITE.phone).toMatch(/^\+36\d{9}$/);
    expect(formatPhone(SITE.phone)).toBe("+36 30 335 2249");
    expect(Object.keys(SITE)).not.toContain("email");
    expect(SITE.name).toBe("Silvania kert");
    expect(STRENGTHS).toHaveLength(4);
  });
  it("a menü minden pontja létező oldalra mutat, és nincs benne egyes szám első személy", () => {
    expect(NAV.map((n) => n.href)).toEqual(["/szolgaltatasok", "/kertepites", "/szolgaltatasi-terulet", "/rolunk", "/kapcsolat"]);
    for (const n of NAV) expect(n.label).not.toMatch(FIRST_PERSON_SINGULAR);
  });
});

describe("szolgáltatások (Szilvia listája szerint)", () => {
  it("hat kiemelt szolgáltatás, a megadott sorrendben", () => {
    expect(TILES.map((s) => s.name)).toEqual([
      "Fűnyírás és traktoros fűnyírás",
      "Sövénynyírás és formázás",
      "Fűkaszálás és területtisztítás",
      "Gyepszellőztetés és gyepfelújítás",
      "Metszés és dísznövényápolás",
      "Tavaszi és őszi kertrendezés",
    ]);
  });
  it("két fő csoport; a kertépítés saját címen él", () => {
    expect(Object.keys(GROUPS)).toEqual(["fenntartas", "epites"]);
    expect(SERVICES.filter((s) => s.group === "epites").map((s) => s.slug)).toEqual(["kertepites"]);
    expect(serviceHref("kertepites")).toBe("/kertepites");
    expect(serviceHref("funyiras")).toBe("/szolgaltatasok/funyiras");
  });
  it("egyedi slug, cím és leírás megfelelő hosszal; a hivatkozások létező oldalra mutatnak", () => {
    const slugs = SERVICES.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const titles = new Set<string>();
    for (const s of SERVICES) {
      expect(s.slug).toMatch(/^[a-z0-9-]+$/);
      expect(s.metaTitle.length, s.slug).toBeLessThanOrEqual(65);
      expect(s.metaTitle.length, s.slug).toBeGreaterThanOrEqual(30);
      expect(s.metaDescription.length, s.slug).toBeLessThanOrEqual(165);
      expect(s.metaDescription.length, s.slug).toBeGreaterThanOrEqual(110);
      titles.add(s.metaTitle);
      expect(s.included.length).toBeGreaterThanOrEqual(4);
      expect(s.imageAlt, s.slug).toContain("illusztráció"); // a képek hangulatképek, nem saját munkák
      for (const r of s.related) expect(serviceBySlug(r), `${s.slug} → ${r}`).toBeDefined();
    }
    expect(titles.size).toBe(SERVICES.length);
  });
  it("a szövegek nem egyes szám első személyűek", () => {
    const texts: string[] = [];
    for (const s of SERVICES) texts.push(s.summary, s.season, ...s.included, ...s.goodToKnow, ...s.faq.flatMap((f) => [f.q, f.a]));
    for (const f of FAQ) texts.push(f.q, f.a);
    for (const a of AREAS) texts.push(a.text);
    for (const g of Object.values(GROUPS)) texts.push(g.lead);
    for (const t of texts) expect(t, t).not.toMatch(FIRST_PERSON_SINGULAR);
  });
});

describe("naptár, területek, galéria", () => {
  it("12 hónap, hónaponként 4 teendő, mind létező szolgáltatásra mutat", () => {
    expect(CALENDAR).toHaveLength(12);
    for (const m of CALENDAR) {
      expect(m.tasks, m.name).toHaveLength(4);
      for (const t of m.tasks) expect(serviceBySlug(t.service), `${m.name} → ${t.service}`).toBeDefined();
    }
    expect(currentMonthIndex(new Date("2026-12-31T23:30:00Z"))).toBe(0); // Budapesten már január
    expect(currentMonthIndex(new Date("2026-06-15T12:00:00Z"))).toBe(5);
  });
  it("a települések szövege egyedi, a jellemző munkák létező oldalra mutatnak", () => {
    expect(new Set(AREAS.map((a) => a.text)).size).toBe(AREAS.length);
    expect(AREAS.filter((a) => a.base)).toHaveLength(1);
    for (const a of AREAS) for (const t of a.typical) expect(serviceBySlug(t), `${a.name} → ${t}`).toBeDefined();
  });
  it("a galéria elemei teljesek (valódi munkák kerülhetnek csak ide)", () => {
    for (const g of GALLERY) {
      expect(g.after.alt.length).toBeGreaterThan(5);
      if (g.service) expect(serviceBySlug(g.service)).toBeDefined();
    }
  });
});
