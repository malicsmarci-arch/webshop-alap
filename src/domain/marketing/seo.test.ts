import { describe, expect, it } from "vitest";
import { auditSeo, charLength, contentPath, isThinContent, normalizeSeoPath, seoIssues, seoSummary, SEO_LIMITS, type SeoSubject } from "./seo";

const base: SeoSubject = { kind: "category", id: "c1", label: "Kategória", path: "/termekek/x" };
const desc = (n: number) => "a".repeat(n);
const codes = (s: SeoSubject, o?: Parameters<typeof seoIssues>[1]) => seoIssues(s, o).map((i) => i.code);

describe("SEO-ellenőrző", () => {
  it("hiányzó cím és leírás hibának számít", () => {
    expect(codes(base)).toEqual(["missing_title", "missing_description"]);
    expect(codes({ ...base, seoTitle: "   ", seoDescription: "" })).toEqual(["missing_title", "missing_description"]);
  });

  it("60 karakteres cím még rendben, 61 túl hosszú – ékezetes betű egy karakter", () => {
    const ok = { ...base, seoTitle: "ő".repeat(SEO_LIMITS.titleMax), seoDescription: desc(100) };
    expect(codes(ok)).toEqual([]);
    expect(codes({ ...ok, seoTitle: "ű".repeat(61) })).toEqual(["title_too_long"]);
    expect(charLength("őű")).toBe(2);
  });

  it("leírás 70–160 karakter között", () => {
    const t = { ...base, seoTitle: "Cím" };
    expect(codes({ ...t, seoDescription: desc(69) })).toEqual(["description_too_short"]);
    expect(codes({ ...t, seoDescription: desc(70) })).toEqual([]);
    expect(codes({ ...t, seoDescription: desc(160) })).toEqual([]);
    expect(codes({ ...t, seoDescription: desc(161) })).toEqual(["description_too_long"]);
  });

  it("terméknél a kép nélküli és alt nélküli képek jelzése", () => {
    const p: SeoSubject = { kind: "product", id: "p", label: "Panel", path: "/termek/p", seoTitle: "Panel", seoDescription: desc(90), images: [] };
    expect(codes(p)).toEqual(["missing_images"]);
    expect(codes({ ...p, images: [{ alt: "Kerámia bögre színminta" }, { alt: "" }, { alt: null }] })).toEqual(["missing_image_alt"]);
    const issue = seoIssues({ ...p, images: [{ alt: " " }] })[0];
    expect(issue.severity).toBe("error");
    expect(issue.message).toContain("1 kép");
  });

  it("az útvonal szerinti felülírás pótolja a hiányzó mezőket", () => {
    const rows = auditSeo([base], [{ path: "/termekek/x", title: "Felülírt cím", description: desc(120), noindex: true }]);
    expect(rows[0].issues).toEqual([]);
    expect(rows[0].overridden).toBe(true);
    expect(rows[0].noindex).toBe(true);
    expect(rows[0].effectiveTitle).toBe("Felülírt cím");
  });

  it("a riport a hibás tételeket előre rendezi, összesít", () => {
    const good = { ...base, id: "g", label: "Jó", path: "/a", seoTitle: "Jó cím", seoDescription: desc(100) };
    const bad = { ...base, id: "b", label: "Rossz", path: "/b" };
    const rows = auditSeo([good, bad]);
    expect(rows.map((r) => r.subject.id)).toEqual(["b", "g"]);
    expect(seoSummary(rows)).toEqual({ total: 2, ok: 1, withErrors: 1, issueCount: 2 });
  });

  it("útvonal-normalizálás, tartalom útvonal és vékony tartalom", () => {
    expect(normalizeSeoPath("termekek/slim/?x=1")).toBe("/termekek/slim");
    expect(normalizeSeoPath("/")).toBe("/");
    expect(contentPath("GUIDE", "a")).toBe("/utmutatok/a");
    expect(contentPath("PAGE", "aszf")).toBe("/info/aszf");
    expect(isThinContent("GUIDE", "rövid")).toBe(true);
    expect(isThinContent("PAGE", "rövid")).toBe(false);
    expect(isThinContent("LANDING", "x".repeat(300))).toBe(false);
  });
});
