import { describe, expect, it } from "vitest";
import { createToken, passwordMatches, verifyToken } from "./admin-auth";
import { configIssues, isIndexable, siteUrl } from "./env";
import { sniffImage } from "./images";
import { clientIpFrom } from "./rate-limit";
import { contentSecurityPolicy, previewAuthOk, securityHeaders } from "./security-headers";
import { assertSafeKey } from "./storage";
import { parseSender, renderMail } from "./email";

const SECRET = "x".repeat(40);

describe("admin munkamenet", () => {
  it("érvényes tokent elfogad, lejártat és hamisítottat nem", () => {
    const now = Date.now();
    const t = createToken(now, SECRET);
    expect(verifyToken(t, now, SECRET)).toBe(true);
    expect(verifyToken(t, now + 13 * 3600 * 1000, SECRET)).toBe(false);
    expect(verifyToken(t, now, "y".repeat(40))).toBe(false);
    const [exp, mac] = t.split(".");
    expect(verifyToken(`${Number(exp) + 9999}.${mac}`, now, SECRET)).toBe(false);
    expect(verifyToken(undefined, now, SECRET)).toBe(false);
    expect(verifyToken(t, now, "short")).toBe(false);
  });
  it("jelszó-ellenőrzés: rövid beállított jelszóval az admin zárva", () => {
    expect(passwordMatches("helyes-jelszo-123", { ADMIN_PASSWORD: "helyes-jelszo-123" })).toBe(true);
    expect(passwordMatches("rossz", { ADMIN_PASSWORD: "helyes-jelszo-123" })).toBe(false);
    expect(passwordMatches("rovid", { ADMIN_PASSWORD: "rovid" })).toBe(false);
    expect(passwordMatches("", {})).toBe(false);
  });
});

describe("képfelismerés tartalom alapján", () => {
  const pad = (b: number[]) => Buffer.concat([Buffer.from(b), Buffer.alloc(16)]);
  it("felismeri a JPEG, PNG, WebP, HEIC fájlt", () => {
    expect(sniffImage(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImage(Buffer.concat([Buffer.from("RIFF0000WEBP"), Buffer.alloc(8)]))).toBe("image/webp");
    expect(sniffImage(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic"), Buffer.alloc(8)]))).toBe("image/heic");
  });
  it("mást elutasít (SVG, HTML, PDF, futtatható)", () => {
    for (const s of ["<svg xmlns='http://www.w3.org/2000/svg'>", "<html><script>alert(1)</script>", "%PDF-1.7 ........", "MZ\x90\x00 .........."]) expect(sniffImage(Buffer.from(s))).toBeNull();
    expect(sniffImage(Buffer.alloc(3))).toBeNull();
  });
});

describe("biztonsági fejlécek", () => {
  it("alapból noindex; csak PUBLIC_INDEXING=true mellett indexelhető, az admin és az API akkor sem", () => {
    expect(securityHeaders({ NODE_ENV: "production" })["X-Robots-Tag"]).toContain("noindex");
    expect(securityHeaders({ NODE_ENV: "production", PUBLIC_INDEXING: "true" })["X-Robots-Tag"]).toBeUndefined();
    expect(securityHeaders({ PUBLIC_INDEXING: "true" }, "/admin")["X-Robots-Tag"]).toContain("noindex");
    expect(securityHeaders({ PUBLIC_INDEXING: "true" }, "/api/ajanlat")["X-Robots-Tag"]).toContain("noindex");
    expect(isIndexable({})).toBe(false);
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

describe("környezet", () => {
  it("siteUrl levágja a záró perjelet", () => {
    expect(siteUrl({ SITE_URL: "https://pelda.hu/" })).toBe("https://pelda.hu");
  });
  it("jelzi a hiányzó éles beállításokat", () => {
    expect(configIssues({}).length).toBeGreaterThan(3);
    expect(configIssues({ DATABASE_URL: "postgresql://x", SESSION_SECRET: "a".repeat(40), ADMIN_PASSWORD: "eleg-hosszu-jelszo", SITE_URL: "https://pelda.hu", EMAIL_PROVIDER: "brevo", BREVO_API_KEY: "k", EMAIL_FROM: "a@b.hu", NOTIFY_EMAIL: "c@d.hu" })).toEqual([]);
  });
  it("kliens-IP: az X-Forwarded-For utolsó eleme, hamisított első elem nem számít", () => {
    const h = (m: Record<string, string>) => (n: string) => m[n] ?? null;
    expect(clientIpFrom(h({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }), {})).toBe("10.0.0.1");
    expect(clientIpFrom(h({}), {})).toBe("unknown");
    expect(clientIpFrom(h({ "x-forwarded-for": "9.9.9.9", "cf-connecting-ip": "5.5.5.5" }), { CLIENT_IP_HEADER: "cf-connecting-ip" })).toBe("9.9.9.9");
  });
});

describe("tárolás és e-mail", () => {
  it("útvonal-bejárást elutasít", () => {
    expect(() => assertSafeKey("ajanlat/2026-11/abc.jpg")).not.toThrow();
    for (const k of ["../titok", "/etc/passwd", "a//b", "a/../b", ""]) expect(() => assertSafeKey(k)).toThrow();
  });
  it("feladó értelmezése és HTML-escape a levélben", () => {
    expect(parseSender("Szilvia <a@pelda.hu>")).toEqual({ name: "Szilvia", email: "a@pelda.hu" });
    expect(parseSender("nem cím")).toBeNull();
    const { html, text } = renderMail({ heading: "Új <script>", rows: [["Név", "<b>X</b>"]] });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;b&gt;X&lt;/b&gt;");
    expect(text).toContain("Név: <b>X</b>");
  });
});
