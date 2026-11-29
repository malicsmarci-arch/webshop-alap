import { NextResponse } from "next/server";
import { z } from "zod";
import { readBodyLimited } from "@/server/body";
import { EVENT_NAMES, recordEvent } from "@/server/events";
import { clientIp, hit, RATE_RULES } from "@/server/rate-limit";

const schema = z.object({ name: z.enum(EVENT_NAMES).exclude(["quote_submit"]), path: z.string().max(200).optional(), detail: z.string().max(80).optional() });

export async function POST(req: Request) {
  if (!(await hit(RATE_RULES.event, await clientIp())).ok) return NextResponse.json({ ok: false }, { status: 429 });
  try {
    const text = (await readBodyLimited(req, 1000)).toString("utf8");
    const d = schema.parse(JSON.parse(text));
    await recordEvent(d.name, d.path, d.detail);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
