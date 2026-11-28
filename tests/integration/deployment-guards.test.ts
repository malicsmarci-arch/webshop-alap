import { describe, expect, it, vi } from "vitest";

const reqHeaders = new Headers({ "x-forwarded-for": "203.0.113.9, 198.51.100.7" });
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => reqHeaders }));

import { db } from "@/server/db";
import { clientIpFrom, enforce, hit, peek, reset, RateLimitError } from "@/server/rate-limit";
import { databaseEnvironmentIssue } from "@/server/startup-checks";
import { DB_ENV_MARKER_KEY } from "@/config/runtime";

const rule = (name: string, limit = 3, windowSec = 60) => ({ name: `test-${name}-${Date.now()}`, limit, windowSec });

describe("rate limiting (Postgres)", () => {
  it("rögzített ablak: a limitig enged, utána tilt, ablak lejártával újraindul", async () => {
    const r = rule("window");
    const t0 = new Date("2026-11-15T10:00:00Z");
    const counts = [];
    for (let i = 0; i < 4; i++) counts.push(await hit(r, "ip1", t0));
    expect(counts.map((c) => c.ok)).toEqual([true, true, true, false]);
    expect(counts[3].retryAfterSec).toBe(60);
    expect((await hit(r, "ip2", t0)).ok).toBe(true); // más alany külön számláló
    const later = new Date(t0.getTime() + 61_000);
    expect(await hit(r, "ip1", later)).toMatchObject({ ok: true, count: 1 });
  });
  it("párhuzamos kérések: atomi számlálás (nincs elveszett növelés)", async () => {
    const r = rule("race", 1000);
    const now = new Date();
    await Promise.all(Array.from({ length: 40 }, () => hit(r, "ip", now)));
    expect((await peek(r, "ip", now)).count).toBe(40);
  });
  it("peek nem növel, reset töröl", async () => {
    const r = rule("peek", 2);
    const now = new Date();
    await hit(r, "a", now);
    expect((await peek(r, "a", now)).count).toBe(1);
    expect((await peek(r, "a", now)).count).toBe(1);
    await reset(r, "a");
    expect((await peek(r, "a", now)).count).toBe(0);
  });
  it("enforce: túllépéskor 429-es RateLimitError, a kliens IP az X-Forwarded-For utolsó eleme", async () => {
    const r = rule("enforce", 1);
    await enforce(r);
    const err = await enforce(r).catch((e) => e);
    expect(err).toBeInstanceOf(RateLimitError);
    expect(err.status).toBe(429);
    expect((await peek(r, "198.51.100.7")).count).toBe(2);
  });
  it("kliens IP: hamisított X-Forwarded-For elejét figyelmen kívül hagyja; Cloudflare-fejléc beállítva", () => {
    const h = (o: Record<string, string>) => (n: string) => o[n] ?? null;
    expect(clientIpFrom(h({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }), {})).toBe("2.2.2.2");
    // cf-connecting-ip csak Cloudflare-edge-től érkezve számít (a közvetlen küldő = XFF utolsó eleme)
    expect(clientIpFrom(h({ "x-forwarded-for": "9.9.9.9, 172.70.1.2", "cf-connecting-ip": "9.9.9.9" }), { CLIENT_IP_HEADER: "cf-connecting-ip" })).toBe("9.9.9.9");
    expect(clientIpFrom(h({ "x-forwarded-for": "1.1.1.1", "cf-connecting-ip": "9.9.9.9" }), { CLIENT_IP_HEADER: "cf-connecting-ip" })).toBe("1.1.1.1"); // megkerült Cloudflare: hamisítható
    expect(clientIpFrom(h({ "cf-connecting-ip": "9.9.9.9" }), { CLIENT_IP_HEADER: "cf-connecting-ip" })).toBe("unknown");
    expect(clientIpFrom(h({ "x-forwarded-for": "1.1.1.1", "x-real-client": "5.5.5.5" }), { CLIENT_IP_HEADER: "x-real-client" })).toBe("5.5.5.5");
    expect(clientIpFrom(h({}), {})).toBe("unknown");
  });
});

describe("adatbázis ↔ környezet jelölő (valós adatbázis)", () => {
  it("a demó seed beállítja a jelölőt; production alkalmazás ezen nem indulhat, staging igen", async () => {
    const marker = await db.setting.findUnique({ where: { key: DB_ENV_MARKER_KEY } });
    expect(marker?.value).toBe("demo");
    expect(await databaseEnvironmentIssue(db, { NODE_ENV: "production", APP_ENV: "production" })).toMatch(/DEMÓ/);
    expect(await databaseEnvironmentIssue(db, { NODE_ENV: "production", APP_ENV: "staging" })).toBeNull();
  });
  it("jelölő nélkül is: demófiókok miatt production nem indul", async () => {
    await db.setting.delete({ where: { key: DB_ENV_MARKER_KEY } });
    try {
      expect(await databaseEnvironmentIssue(db, { NODE_ENV: "production", APP_ENV: "production" })).toMatch(/demófiók/);
    } finally {
      await db.setting.create({ data: { key: DB_ENV_MARKER_KEY, value: "demo" } });
    }
  });
});
