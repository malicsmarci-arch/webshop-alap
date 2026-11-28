import { NextResponse } from "next/server";
import { z } from "zod";
import { boundedRecord } from "@/lib/zod-bounded";
import { ANALYTICS_EVENTS, trackServer } from "@/server/services/analytics";
import { getCurrentUser } from "@/server/auth/session";
import { clientIp, hit, RATE_RULES } from "@/server/rate-limit";

const schema = z.object({
  name: z.enum(ANALYTICS_EVENTS),
  params: boundedRecord(z.union([z.string().max(200), z.number(), z.boolean(), z.null()]), 30).optional(),
  sessionId: z.string().max(64).optional(),
  path: z.string().max(200).optional(),
});

/** Első feles, anonim eseménygyűjtő (GA4-kompatibilis eseménynevek). Személyes adatot nem fogadunk. */
export async function POST(req: Request) {
  if (!(await hit(RATE_RULES.analytics, await clientIp())).ok) return NextResponse.json({ ok: false }, { status: 429 });
  try {
    const text = await req.text();
    if (text.length > 4000) return NextResponse.json({ ok: false }, { status: 413 });
    const d = schema.parse(JSON.parse(text));
    const user = await getCurrentUser();
    await trackServer(d.name, d.params ?? {}, user?.id, d.sessionId, d.path);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
