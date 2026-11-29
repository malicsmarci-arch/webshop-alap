/**
 * Biztonsági fejlécek – futásidőben (middleware) számolva. A webshop-sablon megoldása alapján.
 * CSP: az App Router inline szkripteket injektál, ezért a script-src 'unsafe-inline'-t igényel;
 * minden más szigorú: nincs külső betűtípus, kép vagy beágyazás (a betűk saját kiszolgálásúak).
 */
import { isIndexable, type Env } from "./env";

const GA_HOSTS = ["https://www.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com"];

export function contentSecurityPolicy(env: Env = process.env): string {
  const dev = env.NODE_ENV !== "production";
  const ga = Boolean(env.NEXT_PUBLIC_GA4_ID);
  const d: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : []), ...(ga ? [GA_HOSTS[0]] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...(ga ? GA_HOSTS : [])],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...(dev ? ["ws:", "wss:"] : []), ...(ga ? GA_HOSTS : [])],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "frame-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  const parts = Object.entries(d).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (!dev) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export function securityHeaders(env: Env = process.env, pathname = "/"): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Security-Policy": contentSecurityPolicy(env),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
  if (!isIndexable(env) || pathname.startsWith("/admin") || pathname.startsWith("/api")) h["X-Robots-Tag"] = "noindex, nofollow";
  if (env.NODE_ENV === "production") h["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains";
  return h;
}

/** PREVIEW_BASIC_AUTH="felhasznalo:jelszo" – az előnézet védelme, amíg az oldal nem nyilvános. */
export function previewAuthOk(authorization: string | null, env: Env = process.env): boolean {
  const expected = env.PREVIEW_BASIC_AUTH?.trim();
  if (!expected) return true;
  if (!authorization?.startsWith("Basic ")) return false;
  try {
    const given = atob(authorization.slice(6));
    if (given.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  } catch {
    return false;
  }
}
