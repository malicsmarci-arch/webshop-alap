import "server-only";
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
  event: { name: "event", limit: 300, windowSec: 60 },
  adminLoginFail: { name: "admin-login-fail", limit: 8, windowSec: 15 * 60 },
} satisfies Record<string, RateRule>;

export async function hit(rule: RateRule, subject: string, now = new Date()): Promise<{ ok: boolean; retryAfterSec: number }> {
  const key = `${rule.name}:${subject}`.slice(0, 200);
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
    const b = await db.rateLimitBucket.findUnique({ where: { key: `${rule.name}:${subject}`.slice(0, 200) } });
    return !b || b.expiresAt <= now || b.count < rule.limit;
  } catch {
    return true;
  }
}

/**
 * Kliens-IP: az X-Forwarded-For UTOLSÓ eleme (a legközelebbi megbízható proxy fűzi hozzá);
 * CLIENT_IP_HEADER=cf-connecting-ip csak akkor érvényes, ha a közvetlen küldő Cloudflare-edge.
 */
export function clientIpFrom(get: (name: string) => string | null, env: Env = process.env): string {
  const hops = (get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const peer = hops.length ? hops[hops.length - 1] : null;
  const custom = env.CLIENT_IP_HEADER?.trim().toLowerCase();
  if (custom) {
    const v = get(custom)?.split(",")[0]?.trim();
    const trusted = custom === "cf-connecting-ip" ? !!peer && isCloudflareIp(peer) : true;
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
