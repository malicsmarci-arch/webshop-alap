import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { isCloudflareIp } from "./cloudflare-ips";
import { db } from "./db";
import { log } from "./log";
import { UserError } from "./errors";
import type { Env } from "./env";

/**
 * Kérésfékezés rögzített időablakkal, Postgres-számlálóval (egyetlen atomi SQL-utasítás).
 * A webshop-sablonból átvett megoldás; adatbázis-hiba esetén „fail open”, naplózva.
 */
export interface RateRule {
  name: string;
  limit: number;
  windowSec: number;
}

export const RATE_RULES = {
  quoteSubmit: { name: "quote-submit", limit: 6, windowSec: 60 * 60 },
  photoUpload: { name: "photo-upload", limit: 40, windowSec: 10 * 60 },
  photoRead: { name: "photo-read", limit: 120, windowSec: 60 },
  event: { name: "event", limit: 300, windowSec: 60 },
  adminLoginFail: { name: "admin-login-fail", limit: 8, windowSec: 15 * 60 },
  // IP-től FÜGGETLEN felső korlátok. A kliens-IP a proxy-beállítástól függ és hamisítható lehet,
  // ezért a legfontosabb végpontokat egy közös számláló is védi: ezt IP-cserével nem lehet megkerülni.
  adminLoginFailGlobal: { name: "admin-login-fail-global", limit: 40, windowSec: 15 * 60 },
  quoteSubmitGlobal: { name: "quote-submit-global", limit: 120, windowSec: 60 * 60 },
  photoUploadGlobal: { name: "photo-upload-global", limit: 600, windowSec: 10 * 60 },
} satisfies Record<string, RateRule>;

export const GLOBAL_SUBJECT = "*";

/**
 * A számláló kulcsa. Az alany (jellemzően IP-cím) NEM kerül nyersen az adatbázisba: kulcsolt kivonatát tároljuk,
 * amelyből az IP-cím nem állítható vissza, a számláláshoz mégis elég. A lejárt sorokat a karbantartás törli.
 */
export function bucketKey(rule: RateRule, subject: string, secret = process.env.SESSION_SECRET || "dev-only-rate-limit"): string {
  const id = subject === GLOBAL_SUBJECT ? subject : createHmac("sha256", secret).update(subject).digest("hex").slice(0, 32);
  return `${rule.name}:${id}`;
}

export async function hit(rule: RateRule, subject: string, now = new Date()): Promise<{ ok: boolean; retryAfterSec: number }> {
  const key = bucketKey(rule, subject);
  const windowMs = rule.windowSec * 1000;
  const end = new Date(now.getTime() + windowMs);
  try {
    const rows = await db.$queryRaw<Array<{ count: number; windowStart: Date }>>`
      INSERT INTO "RateLimitBucket" ("key", "windowStart", "count", "expiresAt")
      VALUES (${key}, ${now}, 1, ${end})
      ON CONFLICT ("key") DO UPDATE SET
        "count"       = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
        "windowStart" = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${now} ELSE "RateLimitBucket"."windowStart" END,
        "expiresAt"   = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${end} ELSE "RateLimitBucket"."expiresAt" END
      RETURNING "count", "windowStart"`;
    const { count, windowStart } = rows[0];
    if (Math.random() < 0.02) void db.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: now } } }).catch(() => undefined);
    return { ok: count <= rule.limit, retryAfterSec: Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now.getTime()) / 1000)) };
  } catch (e) {
    log.error("rate limiter unavailable (fail open)", { rule: rule.name, error: e });
    return { ok: true, retryAfterSec: 0 };
  }
}

export async function peek(rule: RateRule, subject: string, now = new Date()): Promise<boolean> {
  try {
    const b = await db.rateLimitBucket.findUnique({ where: { key: bucketKey(rule, subject) } });
    return !b || b.expiresAt <= now || b.count < rule.limit;
  } catch {
    return true;
  }
}

/** Hány megbízható proxy áll az alkalmazás előtt (TRUSTED_PROXY_HOPS, alapérték 1; érvénytelen érték → 1). */
export function trustedProxyHops(env: Env = process.env): number {
  const n = Number(env.TRUSTED_PROXY_HOPS ?? "1");
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 1;
}

/**
 * Kliens-IP meghatározása.
 *
 * Az X-Forwarded-For elejét a kliens tetszőlegesen hamisíthatja; megbízni csak azokban az elemekben lehet,
 * amelyeket a SAJÁT proxyink fűztek hozzá – ezek a lista VÉGÉN állnak. Ha N megbízható proxy van az
 * alkalmazás előtt (TRUSTED_PROXY_HOPS=N), a valódi kliens a hátulról N-edik elem.
 *   - egy proxy (pl. Railway edge, nginx):        TRUSTED_PROXY_HOPS=1 (alapérték)
 *   - CDN + platform-proxy (pl. Cloudflare→Railway): TRUSTED_PROXY_HOPS=2, vagy CLIENT_IP_HEADER=cf-connecting-ip
 *
 * FONTOS: az alkalmazás NEM tehető ki közvetlenül az internetre proxy nélkül – ekkor a fejléc teljes
 * egészében a klienstől jön. Erre az esetre (és hibás beállításra) szolgálnak az IP-független globális korlátok.
 */
export function clientIpFrom(get: (name: string) => string | null, env: Env = process.env): string {
  const hops = (get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const n = trustedProxyHops(env);
  // ha a lista rövidebb, mint a várt proxyk száma, a kérés megkerülte valamelyik proxyt → a legközelebbi küldőt vesszük
  const peerOfChain = hops.length ? hops[hops.length - 1] : null;
  const peer = hops.length >= n ? hops[hops.length - n] : peerOfChain;
  const custom = env.CLIENT_IP_HEADER?.trim().toLowerCase();
  if (custom) {
    const v = get(custom)?.split(",")[0]?.trim();
    const trusted = custom === "cf-connecting-ip" ? !!peerOfChain && isCloudflareIp(peerOfChain) : true;
    if (v && trusted) return v.slice(0, 64);
  }
  return peer?.slice(0, 64) ?? get("x-real-ip")?.trim().slice(0, 64) ?? "unknown";
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return clientIpFrom((n) => h.get(n));
}

export class RateLimitError extends UserError {
  override readonly status = 429;
  constructor(retryAfterSec: number) {
    super(`Túl sok kérés érkezett. Kérjük, próbálja újra ${retryAfterSec > 90 ? `${Math.ceil(retryAfterSec / 60)} perc` : `${retryAfterSec} másodperc`} múlva.`, "rate_limited");
  }
}

export async function enforce(rule: RateRule, subject?: string): Promise<void> {
  const r = await hit(rule, subject ?? (await clientIp()));
  if (!r.ok) throw new RateLimitError(r.retryAfterSec);
}

/** IP-független, közös korlát (lásd RATE_RULES megjegyzését). */
export async function enforceGlobal(rule: RateRule): Promise<void> {
  const r = await hit(rule, GLOBAL_SUBJECT);
  if (!r.ok) {
    log.warn("globális kérésfékezés életbe lépett", { rule: rule.name });
    throw new RateLimitError(r.retryAfterSec);
  }
}
