import { describe, expect, it } from "vitest";
import { QUOTE_SERVICES } from "@/lib/quote";
import { AREAS } from "./areas";
import { CALENDAR, currentMonthIndex } from "./calendar";
import { FAQ } from "./faq";
import { GALLERY } from "./gallery";
import { SERVICES, serviceBySlug } from "./services";

describe("tartalom épsége (SEO és belső hivatkozások)", () => {
  it("a szolgáltatások slugja egyedi és URL-barát", () => {
    const slugs = SERVICES.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]+$/);
  });
  it("minden szolgáltatásnak egyedi, megfelelő hosszúságú címe és leírása van", () => {
    const titles = new Set<string>();
    const descs = new Set<string>();
    for (const s of SERVICES) {
      expect(s.metaTitle.length, s.slug).toBeLessThanOrEqual(70);
      expect(s.metaTitle.length, s.slug).toBeGreaterThanOrEqual(30);
      expect(s.metaDescription.length, s.slug).toBeLessThanOrEqual(165);
      expect(s.metaDescription.length, s.slug).toBeGreaterThanOrEqual(110);
      titles.add(s.metaTitle);
      descs.add(s.metaDescription);
      expect(s.problems.length).toBeGreaterThanOrEqual(3);
      expect(s.faq.length).toBeGreaterThanOrEqual(3);
      expect(QUOTE_SERVICES.some((q) => q.id === s.quoteId), s.slug).toBe(true);
    }
    expect(titles.size).toBe(SERVICES.length);
    expect(descs.size).toBe(SERVICES.length);
  });
  it("a kapcsolódó szolgáltatások, a naptár és a települések létező oldalra mutatnak", () => {
    for (const s of SERVICES) for (const r of s.related) expect(serviceBySlug(r), `${s.slug} → ${r}`).toBeDefined();
    expect(CALENDAR).toHaveLength(12);
    for (const m of CALENDAR) {
      expect(m.tasks).toHaveLength(3);
      for (const t of m.tasks) expect(serviceBySlug(t.service), `${m.name} → ${t.service}`).toBeDefined();
    }
    for (const a of AREAS) for (const t of a.typical) expect(serviceBySlug(t), `${a.name} → ${t}`).toBeDefined();
  });
  it("a települések szövege egyedi (nincs egymást másoló tartalom)", () => {
    expect(new Set(AREAS.map((a) => a.text)).size).toBe(AREAS.length);
    expect(AREAS.filter((a) => a.base)).toHaveLength(1);
  });
  it("az aktuális hónap magyar idő szerint számolódik", () => {
    expect(currentMonthIndex(new Date("2026-12-31T23:30:00Z"))).toBe(0); // Budapesten már január
    expect(currentMonthIndex(new Date("2026-06-15T12:00:00Z"))).toBe(5);
  });
  it("a GYIK és a galéria elemei teljesek", () => {
    for (const f of FAQ) expect(f.a.length).toBeGreaterThan(40);
    for (const g of GALLERY) {
      expect(g.after.alt.length).toBeGreaterThan(5);
      if (g.service) expect(serviceBySlug(g.service)).toBeDefined();
    }
  });
});
