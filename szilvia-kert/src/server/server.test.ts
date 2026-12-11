import { describe, expect, it } from "vitest";
import { configIssues, isIndexable, siteUrl } from "./env";
import { contentSecurityPolicy, previewAuthOk, securityHeaders } from "./security-headers";

describe("biztonsági fejlécek", () => {
  it("alapból noindex; csak PUBLIC_INDEXING=true és valódi https cím mellett indexelhető, az API akkor sem", () => {
    expect(securityHeaders({ NODE_ENV: "production" })["X-Robots-Tag"]).toContain("noindex");
    expect(securityHeaders({ NODE_ENV: "production", PUBLIC_INDEXING: "true", SITE_URL: "https://pelda.hu" })["X-Robots-Tag"]).toBeUndefined();
    expect(securityHeaders({ PUBLIC_INDEXING: "true", SITE_URL: "https://pelda.hu" }, "/api/esemeny")["X-Robots-Tag"]).toContain("noindex");
    expect(isIndexable({})).toBe(false);
    expect(isIndexable({ PUBLIC_INDEXING: "true", SITE_URL: "http://localhost:3000" })).toBe(false);
  });
  it("CSP: nincs külső forrás, kivéve GA beállított azonosítóval", () => {
    const csp = contentSecurityPolicy({ NODE_ENV: "production" });
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("googletagmanager");
    expect(csp).not.toContain("unsafe-eval");
    expect(contentSecurityPolicy({ NODE_ENV: "production", NEXT_PUBLIC_GA4_ID: "G-TESZT" })).toContain("googletagmanager");
  });
  it("előnézet-védelem", () => {
    const env = { PREVIEW_BASIC_AUTH: "szilvia:titkos-jelszo" };
    expect(previewAuthOk(null, {})).toBe(true);
    expect(previewAuthOk(null, env)).toBe(false);
    expect(previewAuthOk("Basic " + btoa("szilvia:titkos-jelszo"), env)).toBe(true);
    expect(previewAuthOk("Basic " + btoa("szilvia:rossz"), env)).toBe(false);
    expect(previewAuthOk("Basic %%%", env)).toBe(false);
  });
});

describe("környezet és build", () => {
  it("a beégetett cím elsőbbséget élvez; eltérésnél figyelmeztet", () => {
    expect(siteUrl({ SITE_URL: "https://pelda.hu/" })).toBe("https://pelda.hu");
    expect(siteUrl({ BUILD_SITE_URL: "https://beegetett.hu", SITE_URL: "https://futasideju.hu" })).toBe("https://beegetett.hu");
    expect(configIssues({ SITE_URL: "https://pelda.hu", PUBLIC_INDEXING: "false" })).toEqual([]);
    expect(configIssues({ BUILD_SITE_URL: "https://a.hu", SITE_URL: "https://b.hu" }).some((i) => i.includes("eltér a buildkor"))).toBe(true);
    expect(configIssues({ BUILD_PUBLIC_INDEXING: "false", PUBLIC_INDEXING: "true", SITE_URL: "https://a.hu" }).some((i) => i.includes("PUBLIC_INDEXING"))).toBe(true);
  });
  it("a build megáll hiányzó vagy alkalmatlan SITE_URL esetén", async () => {
    const { assertBuildSiteUrl } = await import("../../next.config");
    expect(() => assertBuildSiteUrl({})).toThrow(/SITE_URL nincs megadva/);
    expect(() => assertBuildSiteUrl({ SITE_URL: "http://pelda.hu" })).toThrow(/https/);
    expect(() => assertBuildSiteUrl({ SITE_URL: "http://localhost:3000", PUBLIC_INDEXING: "true" })).toThrow(/localhost/);
    expect(assertBuildSiteUrl({ SITE_URL: "https://www.pelda.hu/" })).toBe("https://www.pelda.hu");
  });
  it("middleware: kódolt zárójeles statikus útvonalak és az előnézet-védelem kivételei", async () => {
    const { normalizeStaticPath, PREVIEW_EXEMPT } = await import("../middleware");
    expect(normalizeStaticPath("/_next/static/chunks/app/%28site%29/szolgaltatasok/%5Bslug%5D/page-abc.js")).toBe("/_next/static/chunks/app/(site)/szolgaltatasok/%5Bslug%5D/page-abc.js");
    expect([...PREVIEW_EXEMPT].sort()).toEqual(["/api/health", "/apple-icon.png", "/icon.svg", "/manifest.webmanifest"]);
    for (const p of ["/", "/kapcsolat", "/og.png", "/sitemap.xml"]) expect(PREVIEW_EXEMPT.has(p), p).toBe(false);
  });
});

describe("Railway IaC (staging)", () => {
  it("egyetlen web szolgáltatás, GitHub-forrás és titok nélkül; ismeretlen környezetre hibát dob", async () => {
    const { createRailwayContext } = await import("railway/iac");
    const program = (await import("../../.railway/railway")).default as unknown as (ctx: unknown) => Promise<{ name: string; resources: { address: string; source?: unknown; variables?: Record<string, { type: string; value?: unknown }> }[] }>;
    const p = await program(createRailwayContext({ environment: "staging", command: "plan" } as never));
    expect(p.resources.map((r) => r.address)).toEqual(["service.web"]);
    const web = p.resources[0];
    expect(web.source).toBeUndefined();
    expect(web.variables!.PREVIEW_BASIC_AUTH.type).not.toBe("literal");
    expect(web.variables!.PUBLIC_INDEXING).toMatchObject({ type: "literal", value: "false" });
    await expect((async () => program(createRailwayContext({ environment: "production", command: "plan" } as never)))()).rejects.toThrow(/staging/);
  });
});
