import { isCloudflareIp } from "./cloudflare-ips";
import "server-only";
import { headers } from "next/headers";
import { db } from "./db";
import { log } from "./log";
import { UserError } from "./errors";
import type { Env } from "@/config/runtime";

/**
 * Kérésfékezés (rate limiting) – rögzített időablak, Postgres-ben tárolt számlálóval.
 * Egyetlen atomi SQL-utasítás (INSERT … ON CONFLICT … RETURNING): versenyhelyzet nélkül,
 * több alkalmazáspéldány és újraindítás esetén is pontos. Külön Redis nem szükséges.
 *
 * Adatbázis-hiba esetén „fail open” (naplózva): a fékezés kiesése nem teheti elérhetetlenné
 * a bejelentkezést; a staging kapu és a jelszó-ellenőrzés ettől függetlenül véd.
 */
export interface RateRule {
  /** pl. "login-ip" */
  name: string;
  limit: number;
  windowSec: number;
}

export const RATE_RULES = {
  loginFailIp: { name: "login-fail-ip", limit: 20, windowSec: 15 * 60 },
  loginFailEmail: { name: "login-fail-email", limit: 5, windowSec: 15 * 60 },
  // második faktor: hibás kódok fiókonként (1 millió lehetséges kód mellett 5 / 15 perc)
  mfaFailUser: { name: "mfa-fail-user", limit: 5, windowSec: 15 * 60 },
  register: { name: "register-ip", limit: 10, windowSec: 60 * 60 },
  partnerRegister: { name: "partner-register-ip", limit: 5, windowSec: 60 * 60 },
  upload: { name: "upload-ip", limit: 40, windowSec: 10 * 60 },
  analytics: { name: "analytics-ip", limit: 600, windowSec: 60 },
} satisfies Record<string, RateRule>;

export interface RateResult {
  ok: boolean;
  count: number;
  remaining: number;
  retryAfterSec: number;
}

export async function hit(rule: RateRule, subject: string, now = new Date()): Promise<RateResult> {
  const key = `${rule.name}:${subject}`.slice(0, 200);
  const windowMs = rule.windowSec * 1000;
  try {
    const rows = await db.$queryRaw<Array<{ count: number; windowStart: Date }>>`
      INSERT INTO "RateLimitBucket" ("key", "windowStart", "count", "expiresAt")
      VALUES (${key}, ${now}, 1, ${new Date(now.getTime() + windowMs)})
      ON CONFLICT ("key") DO UPDATE SET
        "count"       = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
        "windowStart" = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${now} ELSE "RateLimitBucket"."windowStart" END,
        "expiresAt"   = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${new Date(now.getTime() + windowMs)} ELSE "RateLimitBucket"."expiresAt" END
      RETURNING "count", "windowStart"`;
    const { count, windowStart } = rows[0];
    if (Math.random() < 0.02) void cleanup(now);
    const retryAfterSec = Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now.getTime()) / 1000));
    return { ok: count <= rule.limit, count, remaining: Math.max(0, rule.limit - count), retryAfterSec };
  } catch (e) {
    log.error("rate limiter unavailable (fail open)", { rule: rule.name, error: e });
    return { ok: true, count: 0, remaining: rule.limit, retryAfterSec: 0 };
  }
}

/** Csak lekérdezés (nem növeli a számlálót) – pl. sikertelen bejelentkezések előzetes ellenőrzése. */
export async function peek(rule: RateRule, subject: string, now = new Date()): Promise<RateResult> {
  const key = `${rule.name}:${subject}`.slice(0, 200);
  try {
    const b = await db.rateLimitBucket.findUnique({ where: { key } });
    if (!b || b.expiresAt <= now) return { ok: true, count: 0, remaining: rule.limit, retryAfterSec: 0 };
    return { ok: b.count < rule.limit, count: b.count, remaining: Math.max(0, rule.limit - b.count), retryAfterSec: Math.max(1, Math.ceil((b.expiresAt.getTime() - now.getTime()) / 1000)) };
  } catch (e) {
    log.error("rate limiter unavailable (fail open)", { rule: rule.name, error: e });
    return { ok: true, count: 0, remaining: rule.limit, retryAfterSec: 0 };
  }
}

export async function reset(rule: RateRule, subject: string): Promise<void> {
  await db.rateLimitBucket.deleteMany({ where: { key: `${rule.name}:${subject}`.slice(0, 200) } }).catch(() => undefined);
}

async function cleanup(now: Date) {
  await db.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: now } } }).catch(() => undefined);
}

/**
 * Kliens IP-cím meghatározása.
 *  - az alap az X-Forwarded-For UTOLSÓ eleme: ezt a legközelebbi (megbízható) proxy –
 *    Railway-n az edge – fűzi hozzá; az első elemeket a kliens tetszőlegesen hamisíthatja.
 *  - CLIENT_IP_HEADER=cf-connecting-ip (Cloudflare-proxy mögött): a fejléc értéke, de CSAK ha a
 *    közvetlen küldő (az XFF utolsó eleme) Cloudflare-edge. Különben (a Cloudflare megkerülése,
 *    közvetlen Railway-kapcsolat) a fejléc hamisítható → az alapszabály érvényes.
 *  - más CLIENT_IP_HEADER (megbízható saját proxy): annak első értéke.
 */
export function clientIpFrom(get: (name: string) => string | null, env: Env = process.env): string {
  const xff = get("x-forwarded-for");
  const hops = xff ? xff.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const peer = hops.length ? hops[hops.length - 1] : null;
  const custom = env.CLIENT_IP_HEADER?.trim().toLowerCase();
  if (custom) {
    const v = get(custom)?.split(",")[0]?.trim();
    const trusted = custom === "cf-connecting-ip" ? !!peer && isCloudflareIp(peer) : true;
    if (v && trusted) return v.slice(0, 64);
  }
  if (peer) return peer.slice(0, 64);
  return get("x-real-ip")?.trim().slice(0, 64) || "unknown";
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return clientIpFrom((n) => h.get(n));
}

export class RateLimitError extends UserError {
  override readonly status: number = 429;
  constructor(public retryAfterSec: number) {
    super(`Túl sok kérés. Kérjük, próbálja újra ${retryAfterSec > 90 ? `${Math.ceil(retryAfterSec / 60)} perc` : `${retryAfterSec} másodperc`} múlva.`);
  }
}

/** Kényelmi segéd: növeli a számlálót, túllépéskor RateLimitError (429). */
export async function enforce(rule: RateRule, subject?: string): Promise<void> {
  const r = await hit(rule, subject ?? (await clientIp()));
  if (!r.ok) {
    log.warn("rate limit exceeded", { rule: rule.name, count: r.count });
    throw new RateLimitError(r.retryAfterSec);
  }
}
