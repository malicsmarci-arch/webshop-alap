import { NextResponse, type NextRequest } from "next/server";
import { previewAuthOk, securityHeaders } from "@/server/security-headers";

/**
 * Minden kérésen: opcionális előnézet-védelem, majd futásidejű biztonsági fejlécek.
 *
 * KIVÉTEL: a fotófeltöltés (/api/ajanlat/foto). A Next.js a middleware-en áthaladó kérések törzsét pufferelve
 * továbbítja, és ez a több megabájtos feltöltéseknél szórványosan CSONKA törzset eredményezett (éles builden mérve:
 * 260 feltöltésből 14–21 hibás; a middleware nélkül 260-ból 0). Ezért ez az útvonal kimarad innen, és a végpont
 * maga végzi el ugyanazt: előnézet-védelem és fejlécek (src/server/api-guard.ts). Regressziós teszt: tests/e2e/security.spec.ts.
 */
export function middleware(req: NextRequest) {
  // Statikus JS-darabok kódolt zárójellel (`%28site%29`): egyes böngésző–proxy–CDN láncok így normalizálják az
  // App Router útvonalcsoportjait, amit a Next.js statikus kiszolgálója nem ismer fel (404 → „Loading chunk failed”,
  // az érintett oldal interaktív részei nem indulnak el). Belső átírás a dekódolt útra – a tartalom ugyanaz.
  // A webshop-sablon middleware-éből átvett megoldás; a Railway-stagingen élesben is előjött.
  const rawPath = new URL(req.url).pathname;
  if (rawPath.startsWith("/_next/static/")) {
    if (!/%2[89]/i.test(rawPath)) return NextResponse.next();
    const fixed = new URL(req.url);
    fixed.pathname = normalizeStaticPath(rawPath);
    return NextResponse.rewrite(fixed);
  }

  const { pathname } = req.nextUrl;
  const sec = securityHeaders(process.env, pathname);
  if (!PREVIEW_EXEMPT.has(pathname) && !previewAuthOk(req.headers.get("authorization"))) {
    return new NextResponse("Az előnézet jelszóval védett.", {
      status: 401,
      headers: { "Content-Type": "text/plain; charset=utf-8", "WWW-Authenticate": 'Basic realm="Elonezet", charset="UTF-8"', "Cache-Control": "no-store", ...sec },
    });
  }
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(sec)) res.headers.set(k, v);
  return res;
}

/**
 * Az előnézet-védelem alól kivett címek:
 *  - az állapotellenőrzés (a tárhely jelszó nélkül hívja);
 *  - a webalkalmazás-leíró és az ikonok: ezeket a böngésző hitelesítő adatok NÉLKÜL kéri le, így jelszóvédelem
 *    mellett 401-et kapnának (konzolhiba minden oldalon). Bizalmas adatot nem tartalmaznak.
 */
export const PREVIEW_EXEMPT: ReadonlySet<string> = new Set(["/api/health", "/manifest.webmanifest", "/icon.svg", "/apple-icon.png"]);

/** `%28` / `%29` → `(` / `)` a statikus útvonalban (más kódolt karakter, pl. `%5B`, változatlan marad). */
export function normalizeStaticPath(rawPath: string): string {
  return rawPath.replace(/%28/gi, "(").replace(/%29/gi, ")");
}

// A második minta kizárólag a statikus darabok fenti átírásához kell; azokra nem fut előnézet-védelem és fejlécezés.
export const config = { runtime: "nodejs", matcher: ["/((?!_next/static|_next/image|api/ajanlat/foto).*)", "/_next/static/:path*"] };
