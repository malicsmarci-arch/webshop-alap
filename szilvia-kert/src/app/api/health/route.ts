import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Állapotellenőrzés a tárhelynek. Az oldalnak nincs adatbázisa: ha a szerver válaszol, működik. */
export function GET() {
  return NextResponse.json({ ok: true });
}
