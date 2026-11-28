/**
 * Biztonsági fejlécek – futásidőben (middleware) számolva, így a környezeti változók
 * (APP_ENV, PUBLIC_INDEXING) a telepítéskor és nem a buildkor döntenek.
 *
 * CSP: a Next.js App Router inline szkripteket injektál (RSC payload), ezért nonce nélkül
 * a `script-src` 'unsafe-inline'-t igényel; nonce-alapú CSP minden oldal dinamikus
 * renderelését kényszerítené. Minden más direktíva szigorú: nincs külső szkript-, kép-,
 * betűtípus- vagy kapcsolatforrás (a betűtípusok saját kiszolgálásúak), nincs beágyazás
 * más oldalba, nincs <object>, a form csak saját originre küldhet.
 */
import { appEnv, type Env } from "./runtime";

const GA_HOSTS = ["https://www.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com"];

export function contentSecurityPolicy(env: Env = process.env): string {
  const dev = env.NODE_ENV !== "production";
  const ga = Boolean(env.NEXT_PUBLIC_GA4_ID) && appEnv(env) !== "staging";
  const d: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : []), ...(ga ? [GA_HOSTS[0]] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...(ga ? GA_HOSTS : [])],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...(dev ? ["ws:", "wss:"] : []), ...(ga ? GA_HOSTS : [])],
    "media-src": ["'self'", "blob:"],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "frame-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'self'"],
  };
  const parts = Object.entries(d).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (!dev) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export function securityHeaders(env: Env = process.env): Record<string, string> {
  const target = appEnv(env);
  const indexable = env.PUBLIC_INDEXING === "true" && target === "production";
  const h: Record<string, string> = {
    "Content-Security-Policy": contentSecurityPolicy(env),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
  if (!indexable) h["X-Robots-Tag"] = "noindex, nofollow, noarchive";
  if (env.NODE_ENV === "production") h["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains";
  if (target === "staging") h["Cache-Control"] = "private, no-store"; // gyorsítótár (pl. Cloudflare) ne tárolja a védett oldalakat
  return h;
}
