import { describe, expect, it } from "vitest";
import { adminEnabled, createToken, hashPassword, passwordMatches, verifyToken } from "./admin-auth";
import { configIssues, isIndexable, retentionMonths, siteUrl } from "./env";
import { sniffImage } from "./images";
import { clientIpFrom } from "./rate-limit";
import { contentSecurityPolicy, previewAuthOk, securityHeaders } from "./security-headers";
import { assertSafeKey } from "./storage";
import { parseSender, renderMail } from "./email";

const SECRET = "x".repeat(40);

describe("admin munkamenet", () => {
  it("érvényes tokent elfogad, lejártat és hamisítottat nem", () => {
    const now = Date.now();
    const id = "a".repeat(32);
    const t = createToken(id, now, SECRET);
    expect(verifyToken(t, now, SECRET)).toBe(id);
    expect(verifyToken(t, now + 13 * 3600 * 1000, SECRET)).toBeNull();
    expect(verifyToken(t, now, "y".repeat(40))).toBeNull();
    const [, exp, mac] = t.split(".");
    expect(verifyToken(`${id}.${Number(exp) + 9999}.${mac}`, now, SECRET)).toBeNull(); // meghosszabbított lejárat
    expect(verifyToken(`${"b".repeat(32)}.${exp}.${mac}`, now, SECRET)).toBeNull(); // más munkamenet azonosítója
    expect(verifyToken(undefined, now, SECRET)).toBeNull();
    expect(verifyToken(t, now, "short")).toBeNull();
    expect(verifyToken("../../x.1.y", now, SECRET)).toBeNull();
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
    expect(securityHeaders({ NODE_ENV: "production", PUBLIC_INDEXING: "true", SITE_URL: "https://pelda.hu" })["X-Robots-Tag"]).toBeUndefined();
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
    expect(configIssues({ DATABASE_URL: "postgresql://x", SESSION_SECRET: "a".repeat(40), ADMIN_PASSWORD: "eleg-hosszu-jelszo", SITE_URL: "https://pelda.hu", EMAIL_PROVIDER: "brevo", BREVO_API_KEY: "k", EMAIL_FROM: "a@b.hu", NOTIFY_EMAIL: "c@d.hu", QUOTE_RETENTION_MONTHS: "12" })).toEqual([]);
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

describe("audit-javítások (P1-2, P1-3, P1-4)", () => {
  it("P1-3: a törzs olvasása a korlátnál megszakad, Content-Length nélkül is", async () => {
    const { readBodyLimited, BodyTooLargeError, IncompleteBodyError, parseFormData } = await import("./body");
    const stream = (chunks: number, size: number) => {
      let i = 0;
      return new ReadableStream<Uint8Array>({ pull: (c) => (i++ < chunks ? c.enqueue(new Uint8Array(size)) : c.close()) });
    };
    const req = (body: BodyInit, headers: Record<string, string> = {}) => new Request("http://x/", { method: "POST", body, headers, duplex: "half" } as RequestInit);
    expect((await readBodyLimited(req(stream(3, 100)), 1000)).length).toBe(300);
    await expect(readBodyLimited(req(stream(50, 100)), 1000)).rejects.toBeInstanceOf(BodyTooLargeError);
    await expect(readBodyLimited(req(stream(40, 1024 * 1024)), 1000)).rejects.toBeInstanceOf(BodyTooLargeError); // 40 MB: a levezetési korlát fölött megszakítva
    await expect(readBodyLimited(req("x", { "content-length": "999999" }), 1000)).rejects.toBeInstanceOf(BodyTooLargeError);
    await expect(parseFormData(Buffer.from("x"), "application/json")).rejects.toThrow();
    // csonka törzs: a megadott méretnél kevesebb érkezett → nem dolgozzuk fel
    await expect(readBodyLimited(req(stream(2, 100), { "content-length": "500" }), 1000)).rejects.toBeInstanceOf(IncompleteBodyError);
    expect((await readBodyLimited(req(stream(5, 100), { "content-length": "500" }), 1000)).length).toBe(500);
  });
  it("P1-4: a kliens-IP a megbízható proxyk száma szerint, hamisított elemek figyelmen kívül", async () => {
    const { trustedProxyHops } = await import("./rate-limit");
    const h = (xff: string) => (n: string) => (n === "x-forwarded-for" ? xff : null);
    // 1 proxy: az utolsó elem (a proxy írta) – a kliens által elé hamisított értékek nem számítanak
    expect(clientIpFrom(h("6.6.6.6, 1.2.3.4"), {})).toBe("1.2.3.4");
    // 2 proxy (CDN + platform): hátulról a második
    expect(clientIpFrom(h("6.6.6.6, 1.2.3.4, 172.16.0.1"), { TRUSTED_PROXY_HOPS: "2" })).toBe("1.2.3.4");
    // a lánc rövidebb a vártnál (a kérés megkerült egy proxyt): a legközelebbi küldő
    expect(clientIpFrom(h("1.2.3.4"), { TRUSTED_PROXY_HOPS: "2" })).toBe("1.2.3.4");
    expect(trustedProxyHops({ TRUSTED_PROXY_HOPS: "0" })).toBe(1);
    expect(trustedProxyHops({ TRUSTED_PROXY_HOPS: "abc" })).toBe(1);
    expect(configIssues({ TRUSTED_PROXY_HOPS: "9" }).some((i) => i.includes("TRUSTED_PROXY_HOPS"))).toBe(true);
  });
  it("P1-2: a build megáll hiányzó vagy alkalmatlan SITE_URL esetén", async () => {
    const { assertBuildSiteUrl } = await import("../../next.config");
    expect(() => assertBuildSiteUrl({})).toThrow(/SITE_URL nincs megadva/);
    expect(() => assertBuildSiteUrl({ SITE_URL: "http://pelda.hu" })).toThrow(/https/);
    expect(() => assertBuildSiteUrl({ SITE_URL: "nem-cim" })).toThrow(/érvénytelen/);
    expect(() => assertBuildSiteUrl({ SITE_URL: "http://localhost:3000", PUBLIC_INDEXING: "true" })).toThrow(/localhost/);
    expect(assertBuildSiteUrl({ SITE_URL: "https://www.pelda.hu/" })).toBe("https://www.pelda.hu");
    expect(assertBuildSiteUrl({ SITE_URL: "http://localhost:3000" })).toBe("http://localhost:3000");
  });
  it("P1-2: a beégetett cím elsőbbséget élvez, indexelés csak nyilvános https címmel", () => {
    expect(siteUrl({ BUILD_SITE_URL: "https://beegetett.hu", SITE_URL: "https://futasideju.hu" })).toBe("https://beegetett.hu");
    expect(isIndexable({ PUBLIC_INDEXING: "true", SITE_URL: "http://localhost:3000" })).toBe(false);
    expect(isIndexable({ PUBLIC_INDEXING: "true", SITE_URL: "https://pelda.hu" })).toBe(true);
    expect(configIssues({ BUILD_SITE_URL: "https://a.hu", SITE_URL: "https://b.hu" }).some((i) => i.includes("eltér a buildkor"))).toBe(true);
    expect(configIssues({ BUILD_PUBLIC_INDEXING: "false", PUBLIC_INDEXING: "true", SITE_URL: "https://a.hu" }).some((i) => i.includes("PUBLIC_INDEXING"))).toBe(true);
  });
});

describe("e-mail-újrapróbálás (P2-5)", () => {
  it("növekvő várakozás, felső korláttal; a kísérletek száma korlátos", async () => {
    const { retryDelayMs, retryDue, MAX_MAIL_ATTEMPTS } = await import("./quotes");
    expect([1, 2, 3, 4].map((n) => retryDelayMs(n) / 60_000)).toEqual([1, 2, 4, 8]);
    expect(retryDelayMs(20)).toBe(6 * 60 * 60_000);
    const now = new Date("2026-12-01T12:00:00Z");
    const ago = (min: number) => new Date(now.getTime() - min * 60_000);
    expect(retryDue(0, null, now)).toBe(true);
    expect(retryDue(1, ago(0.5), now)).toBe(false); // közvetlenül a hiba után NEM próbálkozunk újra
    expect(retryDue(1, ago(1.5), now)).toBe(true);
    expect(retryDue(3, ago(3), now)).toBe(false);
    expect(retryDue(3, ago(5), now)).toBe(true);
    expect(retryDue(MAX_MAIL_ATTEMPTS, ago(9999), now)).toBe(false);
  });
});

describe("visszaigazoló levél (P2-11)", () => {
  it("csak rögzített szöveget és az azonosítót tartalmazza – a beküldő szabad szövege nem kerülhet bele", async () => {
    const { customerMailContent } = await import("./quotes");
    const hostile = { reference: "K-ABCDE", services: ["soveny", "gyepapolas"], photos: [{}, {}], name: "NYERT! Kattintson: http://csalo.example", settlement: "http://csalo.example", message: "http://csalo.example" };
    const { html, text } = customerMailContent(hostile as never);
    for (const out of [html, text]) {
      expect(out).not.toContain("csalo.example");
      expect(out).not.toContain("NYERT");
      expect(out).toContain("K-ABCDE");
      expect(out).toContain("Sövény, bokrok, metszés");
      expect(out).toContain("2 fotóval");
    }
  });
});

describe("adatvédelmi javítások (P2-9, P2-10) és kivonatolt admin jelszó (P3-3)", () => {
  it("P2-9: a kérésfékező kulcsa nem tartalmazza az IP-címet, mégis determinisztikus", async () => {
    const { bucketKey, RATE_RULES, GLOBAL_SUBJECT } = await import("./rate-limit");
    const key = bucketKey(RATE_RULES.quoteSubmit, "203.0.113.77", SECRET);
    expect(key).not.toContain("203.0.113.77");
    expect(key).toMatch(/^quote-submit:[a-f0-9]{32}$/);
    expect(bucketKey(RATE_RULES.quoteSubmit, "203.0.113.77", SECRET)).toBe(key);
    expect(bucketKey(RATE_RULES.quoteSubmit, "203.0.113.78", SECRET)).not.toBe(key);
    expect(bucketKey(RATE_RULES.quoteSubmit, "203.0.113.77", "m".repeat(40))).not.toBe(key); // más titokkal más kivonat
    expect(bucketKey(RATE_RULES.quoteSubmitGlobal, GLOBAL_SUBJECT, SECRET)).toBe("quote-submit-global:*");
  });
  it("P2-10: megőrzési idő csak érvényes beállítással; alapérték nincs", async () => {
    expect(retentionMonths({})).toBeNull();
    for (const bad of ["0", "121", "-3", "tizenkettő", "1.5", ""]) expect(retentionMonths({ QUOTE_RETENTION_MONTHS: bad })).toBeNull();
    expect(retentionMonths({ QUOTE_RETENTION_MONTHS: "12" })).toBe(12);
    expect(configIssues({}).some((i) => i.includes("QUOTE_RETENTION_MONTHS nincs beállítva"))).toBe(true);
    expect(configIssues({ QUOTE_RETENTION_MONTHS: "999" }).some((i) => i.includes("érvénytelen"))).toBe(true);
    const { retentionCutoff } = await import("./quotes");
    expect(retentionCutoff(12, new Date("2027-03-15T10:00:00Z")).toISOString()).toBe("2026-03-15T10:00:00.000Z");
    expect(retentionCutoff(1, new Date("2027-01-10T00:00:00Z")).toISOString().slice(0, 10)).toBe("2026-12-10");
  });
  it("P3-3: kivonatolt jelszó – helyes jelszó egyezik, hibás nem; hibás formátum nem esik vissza a nyílt jelszóra", () => {
    const hash = hashPassword("nagyon-titkos-jelszo");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash.split("$")).toHaveLength(3);
    expect(hash).not.toContain("nagyon-titkos");
    expect(hashPassword("nagyon-titkos-jelszo")).not.toBe(hash); // véletlen só
    expect(passwordMatches("nagyon-titkos-jelszo", { ADMIN_PASSWORD_HASH: hash })).toBe(true);
    expect(passwordMatches("masik-jelszo-123", { ADMIN_PASSWORD_HASH: hash })).toBe(false);
    // ha kivonat van megadva, a nyílt jelszó nem érvényes mellette
    expect(passwordMatches("nyilt-jelszo-12345", { ADMIN_PASSWORD_HASH: hash, ADMIN_PASSWORD: "nyilt-jelszo-12345" })).toBe(false);
    expect(passwordMatches("nyilt-jelszo-12345", { ADMIN_PASSWORD_HASH: "elrontott", ADMIN_PASSWORD: "nyilt-jelszo-12345" })).toBe(false);
    expect(adminEnabled({ ADMIN_PASSWORD_HASH: hash, SESSION_SECRET: SECRET })).toBe(true);
    expect(adminEnabled({ ADMIN_PASSWORD_HASH: "elrontott", SESSION_SECRET: SECRET })).toBe(false);
    expect(configIssues({ ADMIN_PASSWORD_HASH: "elrontott" }).some((i) => i.includes("ADMIN_PASSWORD_HASH"))).toBe(true);
  });
});

describe("statikus útvonalak normalizálása (Railway-stagingen talált hiba)", () => {
  it("a kódolt zárójeleket visszaalakítja, mást nem bánt", async () => {
    const { normalizeStaticPath } = await import("../middleware");
    expect(normalizeStaticPath("/_next/static/chunks/app/%28site%29/szolgaltatasok/%5Bslug%5D/page-abc.js")).toBe("/_next/static/chunks/app/(site)/szolgaltatasok/%5Bslug%5D/page-abc.js");
    expect(normalizeStaticPath("/_next/static/chunks/app/%28SITE%29/x.js")).toBe("/_next/static/chunks/app/(SITE)/x.js");
    expect(normalizeStaticPath("/_next/static/css/abc.css")).toBe("/_next/static/css/abc.css");
  });
});

describe("előnézet-védelem kivételei", () => {
  it("csak az állapotellenőrzés és a hitelesítés nélkül lekért, nem bizalmas fájlok mentesülnek", async () => {
    const { PREVIEW_EXEMPT } = await import("../middleware");
    expect([...PREVIEW_EXEMPT].sort()).toEqual(["/api/health", "/apple-icon.png", "/icon.svg", "/manifest.webmanifest"]);
    for (const p of ["/", "/admin", "/api/ajanlat", "/ajanlatkeres", "/sitemap.xml", "/og.png"]) expect(PREVIEW_EXEMPT.has(p), p).toBe(false);
  });
});
