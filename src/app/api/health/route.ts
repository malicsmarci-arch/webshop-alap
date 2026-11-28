import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { appEnv } from "@/config/runtime";
import { isShuttingDown, uptimeSeconds } from "@/server/lifecycle";

export const dynamic = "force-dynamic";

/**
 * Egészség-ellenőrzés (Railway healthcheck + monitorozás). A staging hozzáférés-kapu alól
 * mentes, ezért szándékosan nem ad ki érzékeny adatot (nincs titok, nincs ügyféladat).
 * 200 = fut és eléri az adatbázist; 503 = adatbázis-hiba vagy leállítás folyamatban.
 */
export async function GET() {
  let database: "ok" | "error" = "ok";
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    database = "error";
  }
  const shuttingDown = isShuttingDown();
  const ok = database === "ok" && !shuttingDown;
  return NextResponse.json(
    {
      status: ok ? "ok" : shuttingDown ? "shutting-down" : "degraded",
      database,
      appEnv: appEnv(),
      release: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      uptimeSeconds: uptimeSeconds(),
    },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
