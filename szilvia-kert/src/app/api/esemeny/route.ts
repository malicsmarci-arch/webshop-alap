import { NextResponse } from "next/server";
import { log } from "@/server/log";

const NAMES = new Set(["phone_click", "facebook_click", "service_view"]);
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[^\p{L}\p{N}/_.-]/gu, "").slice(0, max) : undefined);

// Egyszerű, memóriában tartott korlát (példányonként): percenként legfeljebb ennyi esemény kerül a naplóba.
let windowStart = 0;
let count = 0;
const LIMIT_PER_MINUTE = 600;

/**
 * Névtelen eseményjelzés (pl. kattintás a telefonszámra). Nem tárol semmit adatbázisban, sütit és azonosítót
 * nem használ: egyetlen naplósort ír, amelyből a tárhely naplójában megszámolható a hívásgombok használata.
 */
export async function POST(req: Request) {
  const now = Date.now();
  if (now - windowStart > 60_000) {
    windowStart = now;
    count = 0;
  }
  if (++count > LIMIT_PER_MINUTE) return NextResponse.json({ ok: false }, { status: 429 });
  try {
    const text = await req.text();
    if (text.length > 1000) return NextResponse.json({ ok: false }, { status: 413 });
    const d = JSON.parse(text) as Record<string, unknown>;
    if (typeof d.name !== "string" || !NAMES.has(d.name)) return NextResponse.json({ ok: false }, { status: 400 });
    log.info("esemény", { event: d.name, path: clean(d.path, 120), detail: clean(d.detail, 60) });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
