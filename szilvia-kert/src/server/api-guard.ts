import { NextResponse } from "next/server";
import { previewAuthOk } from "./security-headers";

/** A middleware-ből kivett API-útvonalak válaszfejlécei. */
export const API_HEADERS = { "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" } as const;

/**
 * Előnézet-védelem azokra az útvonalakra, amelyek nem mennek át a middleware-en (lásd src/middleware.ts).
 * Ha a kérés nem jogosult, a visszaadott választ kell elküldeni; egyébként `null`.
 */
export function apiGuard(req: Request): NextResponse | null {
  if (previewAuthOk(req.headers.get("authorization"))) return null;
  return new NextResponse("Az előnézet jelszóval védett.", { status: 401, headers: { ...API_HEADERS, "WWW-Authenticate": 'Basic realm="Elonezet", charset="UTF-8"' } });
}
