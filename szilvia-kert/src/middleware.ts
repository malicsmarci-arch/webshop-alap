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
  const { pathname } = req.nextUrl;
  const sec = securityHeaders(process.env, pathname);
  if (pathname !== "/api/health" && !previewAuthOk(req.headers.get("authorization"))) {
    return new NextResponse("Az előnézet jelszóval védett.", {
      status: 401,
      headers: { "Content-Type": "text/plain; charset=utf-8", "WWW-Authenticate": 'Basic realm="Elonezet", charset="UTF-8"', "Cache-Control": "no-store", ...sec },
    });
  }
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(sec)) res.headers.set(k, v);
  return res;
}

export const config = { runtime: "nodejs", matcher: ["/((?!_next/static|_next/image|api/ajanlat/foto).*)"] };
