/**
 * Staging hozzáférés-kapu – a middleware minden kérésnél lefuttatja.
 *
 * A Railway által adott publikus URL önmagában NEM védelem, és a Cloudflare DNS-proxy sem
 * hitelesít. Ezért a kapu az alkalmazásban fut („defense in depth”):
 *
 *  - basic:             HTTP Basic Auth (STAGING_BASIC_AUTH) – domain nélkül is működik
 *                       (pl. az első, *.up.railway.app címen futó stagingnél).
 *  - cloudflare-access: a Cloudflare Access által aláírt `Cf-Access-Jwt-Assertion` JWT
 *                       ellenőrzése (aláírás a csapat JWKS-kulcsaival, iss, aud, exp).
 *                       Aki a Cloudflare-t megkerülve közvetlenül a Railway-címet hívja,
 *                       annak nincs érvényes tokene → 403.
 *
 * Hibás vagy hiányzó konfiguráció staging környezetben → 503 (zárva marad, „fail closed”).
 * Kivétel kizárólag a Railway egészség-ellenőrzés: /api/health (nem ad ki érzékeny adatot).
 */
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { accessMode, appEnv, CF_TEAM_DOMAIN_RE, parseBasicAuthUsers, type Env } from "@/config/runtime";
import { BRAND } from "@/config/brand";

/** A kapu alól mentes útvonalak – szándékosan rögzített, kódban felülvizsgálandó lista. */
export const GATE_EXEMPT_PATHS = ["/api/health"] as const;

export type GateDecision =
  | { ok: true; identity?: string }
  | { ok: false; status: 401 | 403 | 503; reason: string; headers?: Record<string, string> };

// WebCrypto: Node.js és Edge futtatókörnyezetben is működik (a middleware mindkettőben futhat)
const enc = new TextEncoder();
async function sha(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}
/** Konstans idejű összehasonlítás a SHA-256 kivonatokon (a hossz sem szivárog). */
async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
function decodeBase64Utf8(b64: string): string {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw new Error("base64");
  const bin = atob(b64);
  return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export async function checkBasicAuth(header: string | null, raw: string | undefined): Promise<GateDecision> {
  const challenge = { "WWW-Authenticate": `Basic realm="${BRAND.name} staging", charset="UTF-8"` };
  const { users } = parseBasicAuthUsers(raw);
  if (!users.length) return { ok: false, status: 503, reason: "basic-auth-misconfigured" };
  if (!header?.startsWith("Basic ")) return { ok: false, status: 401, reason: "missing-credentials", headers: challenge };
  let decoded = "";
  try {
    decoded = decodeBase64Utf8(header.slice(6).trim());
  } catch {
    return { ok: false, status: 401, reason: "malformed-credentials", headers: challenge };
  }
  const i = decoded.indexOf(":");
  const user = i >= 0 ? decoded.slice(0, i) : "";
  const pass = i >= 0 ? decoded.slice(i + 1) : "";
  // minden felhasználót végigellenőrzünk (időzítés nem árulja el, melyik név létezik)
  let match: string | undefined;
  for (const u of users) {
    const [nameOk, passOk] = await Promise.all([safeEqual(u.user, user), safeEqual(u.password, pass)]);
    if (nameOk && passOk) match = u.user;
  }
  return match ? { ok: true, identity: `basic:${match}` } : { ok: false, status: 401, reason: "invalid-credentials", headers: challenge };
}

const jwksCache = new Map<string, JWTVerifyGetKey>();
function teamJwks(team: string): JWTVerifyGetKey {
  let j = jwksCache.get(team);
  if (!j) {
    j = createRemoteJWKSet(new URL(`https://${team}/cdn-cgi/access/certs`), { cooldownDuration: 30_000, cacheMaxAge: 10 * 60_000 });
    jwksCache.set(team, j);
  }
  return j;
}

export async function checkCloudflareAccess(token: string | null, env: Env, keys?: JWTVerifyGetKey): Promise<GateDecision> {
  const team = env.CF_ACCESS_TEAM_DOMAIN ?? "";
  const aud = env.CF_ACCESS_AUD ?? "";
  if (!CF_TEAM_DOMAIN_RE.test(team) || !aud) return { ok: false, status: 503, reason: "cf-access-misconfigured" };
  if (!token) return { ok: false, status: 403, reason: "missing-cf-access-token" };
  try {
    const { payload } = await jwtVerify(token, keys ?? teamJwks(team), { issuer: `https://${team}`, audience: aud, algorithms: ["RS256"], clockTolerance: 30 });
    const who = typeof payload.email === "string" ? payload.email : typeof payload.common_name === "string" ? `service:${payload.common_name}` : String(payload.sub ?? "?");
    return { ok: true, identity: `cf:${who}` };
  } catch {
    return { ok: false, status: 403, reason: "invalid-cf-access-token" };
  }
}

export interface GateRequest {
  pathname: string;
  header(name: string): string | null;
}

/** A kapu bekapcsolt-e: stagingben mindig; máshol csak ha STAGING_ACCESS_MODE kifejezetten be van állítva. */
export function gateActive(env: Env): boolean {
  return appEnv(env) === "staging" || accessMode(env) !== "off";
}

export async function evaluateGate(req: GateRequest, env: Env = process.env, keys?: JWTVerifyGetKey): Promise<GateDecision> {
  if (!gateActive(env)) return { ok: true };
  if ((GATE_EXEMPT_PATHS as readonly string[]).includes(req.pathname)) return { ok: true };
  const mode = accessMode(env);
  if (mode === "basic") return checkBasicAuth(req.header("authorization"), env.STAGING_BASIC_AUTH);
  if (mode === "cloudflare-access") return checkCloudflareAccess(req.header("cf-access-jwt-assertion"), env, keys);
  return { ok: false, status: 503, reason: mode === "invalid" ? "access-mode-invalid" : "access-mode-missing" };
}

export const GATE_MESSAGES: Record<number, string> = {
  401: `${BRAND.name} staging – a hozzáféréshez bejelentkezés szükséges.`,
  403: `${BRAND.name} staging – nincs hozzáférése ehhez a tesztkörnyezethez.`,
  503: `${BRAND.name} staging – a hozzáférés-védelem nincs helyesen beállítva, ezért a felület zárva marad.`,
};
