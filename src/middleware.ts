import { NextResponse, type NextRequest } from "next/server";
import { evaluateGate, GATE_MESSAGES } from "@/server/access-gate";
import { securityHeaders } from "@/config/security-headers";
import { log } from "@/server/log";

/**
 * Minden kérésen:
 *  1. staging hozzáférés-kapu (src/server/access-gate.ts) – zárva, ha nincs jogosultság;
 *  2. futásidejű biztonsági fejlécek (CSP, HSTS, noindex…);
 *  3. az útvonal továbbítása a szerverkomponenseknek (admin jogosultság-nézethez).
 * Node.js futtatókörnyezet: a környezeti változókat futásidőben olvassa (nem a buildkor).
 */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const env = process.env;
  const decision = await evaluateGate({ pathname, header: (n) => req.headers.get(n) }, env);
  const sec = securityHeaders(env);
  if (pathname.startsWith("/_next/static")) delete sec["Cache-Control"]; // tartalom-hash-elt fájlok gyorsítótárazhatók

  if (!decision.ok) {
    if (decision.status !== 401) log.warn("staging-gate denied", { status: decision.status, reason: decision.reason, path: pathname });
    return new NextResponse(GATE_MESSAGES[decision.status], {
      status: decision.status,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...sec, ...decision.headers },
    });
  }

  // Statikus JS-darabok kódolt zárójellel (`%28shop%29`): egyes proxyk / CDN-ek így normalizálják az
  // App Router útvonalcsoportjait, amit a Next.js statikus kiszolgálója nem ismer fel (404 → ChunkLoadError).
  // Belső átírás a dekódolt útra – a tartalom és a cache-kulcs ugyanaz marad.
  const rawPath = new URL(req.url).pathname;
  if (rawPath.startsWith("/_next/static/") && /%2[89]/i.test(rawPath)) {
    const fixed = new URL(req.url);
    fixed.pathname = normalizeStaticPath(rawPath);
    const res = NextResponse.rewrite(fixed);
    for (const [k, v] of Object.entries(sec)) res.headers.set(k, v);
    return res;
  }

  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname);
  if (decision.identity) headers.set("x-staging-identity", decision.identity);
  else headers.delete("x-staging-identity");
  const res = NextResponse.next({ request: { headers } });
  for (const [k, v] of Object.entries(sec)) res.headers.set(k, v);
  return res;
}

/** `%28` / `%29` → `(` / `)` a statikus útvonalban (más kódolt karakter, pl. `%5B`, változatlan marad). */
export function normalizeStaticPath(rawPath: string): string {
  return rawPath.replace(/%28/gi, "(").replace(/%29/gi, ")");
}

export const config = {
  runtime: "nodejs",
  matcher: ["/:path*"],
};
