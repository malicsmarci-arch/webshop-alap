import { describe, expect, it, beforeAll } from "vitest";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from "jose";
import { checkBasicAuth, evaluateGate, gateActive } from "./access-gate";

const users = "anna:Q8v2-kX9p-Lm4t-Zr7w,bela:Zz9-yy8-xx7-ww6-vv5";
const basic = (u: string, p: string) => `Basic ${Buffer.from(`${u}:${p}`).toString("base64")}`;
const req = (pathname: string, h: Record<string, string> = {}) => ({ pathname, header: (n: string) => h[n.toLowerCase()] ?? null });
const team = "example.cloudflareaccess.com";
const aud = "a1".repeat(32);
const cfEnv = { NODE_ENV: "production", APP_ENV: "staging", STAGING_ACCESS_MODE: "cloudflare-access", CF_ACCESS_TEAM_DOMAIN: team, CF_ACCESS_AUD: aud };

let keys: JWTVerifyGetKey;
let sign: (claims: Record<string, unknown>, opts?: { iss?: string; aud?: string; exp?: string }) => Promise<string>;
let foreignSign: typeof sign;

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const other = await generateKeyPair("RS256");
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" }] });
  const mk = (pk: CryptoKey, kid: string) => (claims: Record<string, unknown>, o: { iss?: string; aud?: string; exp?: string } = {}) =>
    new SignJWT(claims).setProtectedHeader({ alg: "RS256", kid }).setIssuer(o.iss ?? `https://${team}`).setAudience(o.aud ?? aud).setIssuedAt().setExpirationTime(o.exp ?? "5m").sign(pk);
  sign = mk(privateKey, "k1");
  foreignSign = mk(other.privateKey, "k1");
});

describe("staging hozzáférés-kapu", () => {
  it("fejlesztésben és productionben (beállítás nélkül) nem aktív; stagingben mindig", () => {
    expect(gateActive({ NODE_ENV: "development" })).toBe(false);
    expect(gateActive({ NODE_ENV: "production", APP_ENV: "production" })).toBe(false);
    expect(gateActive({ NODE_ENV: "production", APP_ENV: "staging" })).toBe(true);
  });
  it("stagingben hiányzó / hibás mód → 503 (zárva marad)", async () => {
    expect(await evaluateGate(req("/"), { NODE_ENV: "production", APP_ENV: "staging" })).toMatchObject({ ok: false, status: 503 });
    expect(await evaluateGate(req("/"), { NODE_ENV: "production", APP_ENV: "staging", STAGING_ACCESS_MODE: "basic" })).toMatchObject({ ok: false, status: 503 });
    expect(await evaluateGate(req("/"), { NODE_ENV: "production", APP_ENV: "staging", STAGING_ACCESS_MODE: "nyitott" })).toMatchObject({ ok: false, status: 503 });
  });
  it("csak a /api/health mentes – minden más (statikus, API, admin, webhook) védett", async () => {
    const env = { NODE_ENV: "production", APP_ENV: "staging", STAGING_ACCESS_MODE: "basic", STAGING_BASIC_AUTH: users };
    expect(await evaluateGate(req("/api/health"), env)).toEqual({ ok: true });
    for (const p of ["/", "/admin", "/api/v1/products", "/api/payments/webhook/mock", "/_next/static/x.js", "/brand/webshop-logo.svg", "/api/health/../admin"])
      expect(await evaluateGate(req(p), env)).toMatchObject({ ok: false, status: 401 });
  });
});

describe("Basic Auth", () => {
  it("helyes, hibás, hiányzó, hibás formátumú hitelesítés", async () => {
    expect(await checkBasicAuth(basic("anna", "Q8v2-kX9p-Lm4t-Zr7w"), users)).toEqual({ ok: true, identity: "basic:anna" });
    expect(await checkBasicAuth(basic("bela", "Zz9-yy8-xx7-ww6-vv5"), users)).toMatchObject({ ok: true });
    expect(await checkBasicAuth(basic("anna", "Zz9-yy8-xx7-ww6-vv5"), users)).toMatchObject({ ok: false, status: 401 }); // más felhasználó jelszava
    expect(await checkBasicAuth(basic("anna", "q8v2-kx9p-lm4t-zr7w"), users)).toMatchObject({ ok: false, status: 401 });
    expect(await checkBasicAuth(null, users)).toMatchObject({ ok: false, status: 401, headers: { "WWW-Authenticate": expect.stringContaining("Basic") } });
    expect(await checkBasicAuth("Bearer x", users)).toMatchObject({ ok: false, status: 401 });
    expect(await checkBasicAuth("Basic !!!", users)).toMatchObject({ ok: false, status: 401 });
    expect(await checkBasicAuth(basic("anna", "x"), "")).toMatchObject({ ok: false, status: 503 });
  });
});

describe("Cloudflare Access JWT", () => {
  it("érvényes, a csapat kulcsával aláírt token → beenged, az e-mail az identitás", async () => {
    const t = await sign({ email: "tesztelo@example.test", sub: "u1" });
    expect(await evaluateGate(req("/admin", { "cf-access-jwt-assertion": t }), cfEnv, keys)).toEqual({ ok: true, identity: "cf:tesztelo@example.test" });
  });
  it("service token (common_name) is elfogadott", async () => {
    const t = await sign({ common_name: "ci-bot.access", sub: "" });
    expect(await evaluateGate(req("/", { "cf-access-jwt-assertion": t }), cfEnv, keys)).toMatchObject({ ok: true, identity: "cf:service:ci-bot.access" });
  });
  it("hiányzó, idegen kulccsal aláírt, rossz aud/iss, lejárt token → 403", async () => {
    const h = (t: string) => req("/", { "cf-access-jwt-assertion": t });
    expect(await evaluateGate(req("/"), cfEnv, keys)).toMatchObject({ ok: false, status: 403 });
    expect(await evaluateGate(h(await foreignSign({ email: "x@y" })), cfEnv, keys)).toMatchObject({ ok: false, status: 403 });
    expect(await evaluateGate(h(await sign({ email: "x@y" }, { aud: "b2".repeat(32) })), cfEnv, keys)).toMatchObject({ ok: false, status: 403 });
    expect(await evaluateGate(h(await sign({ email: "x@y" }, { iss: "https://masik.cloudflareaccess.com" })), cfEnv, keys)).toMatchObject({ ok: false, status: 403 });
    expect(await evaluateGate(h(await sign({ email: "x@y" }, { exp: "-10m" })), cfEnv, keys)).toMatchObject({ ok: false, status: 403 });
    expect(await evaluateGate(h("nem.jwt.token"), cfEnv, keys)).toMatchObject({ ok: false, status: 403 });
  });
  it("hiányos Cloudflare-beállítás → 503", async () => {
    expect(await evaluateGate(req("/"), { ...cfEnv, CF_ACCESS_AUD: "" }, keys)).toMatchObject({ ok: false, status: 503 });
  });
});
