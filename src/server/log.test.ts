import { describe, expect, it } from "vitest";
import { formatLog, redact } from "./log";

describe("strukturált naplózás", () => {
  it("élesben egysoros JSON level/message/env mezőkkel", () => {
    const line = formatLog("info", "server starting", { port: 8080 }, { NODE_ENV: "production", APP_ENV: "staging", RAILWAY_GIT_COMMIT_SHA: "abcdef1234567890" }, new Date("2026-11-15T10:00:00Z"));
    expect(JSON.parse(line)).toEqual({ level: "info", message: "server starting", time: "2026-11-15T10:00:00.000Z", service: "webshop-web", env: "staging", release: "abcdef123456", port: 8080 });
    expect(line.includes("\n")).toBe(false);
  });
  it("titkok és személyes adatok kitakarva (beágyazva is)", () => {
    const r = redact({ password: "x", nested: { sessionToken: "t", Authorization: "Basic x", email: "a@b", ok: 1 }, list: [{ apiKey: "k" }] }) as Record<string, unknown>;
    expect(JSON.stringify(r)).not.toMatch(/"x"|"t"|Basic|a@b|"k"/);
    expect((r.nested as Record<string, unknown>).ok).toBe(1);
  });
  it("hibaobjektum: név, üzenet, rövidített stack", () => {
    const r = redact({ error: new Error("hiba") }) as { error: { message: string } };
    expect(r.error.message).toBe("hiba");
  });
  it("fejlesztésben olvasható szöveg", () => {
    expect(formatLog("warn", "valami", {}, { NODE_ENV: "development" })).toBe("WARN  valami");
  });
  it("szabad szöveg: hibaüzenetben és stackben sincs titok vagy e-mail", () => {
    const e = new Error("connect failed postgresql://webshop:S3cr3tPw@db.internal:5432/app for vevo@example.com, Authorization: Bearer abcdefghijklmnop, password=hunter2x");
    const out = JSON.stringify(redact({ error: e }));
    for (const leak of ["S3cr3tPw", "vevo@example.com", "abcdefghijklmnop", "hunter2x"]) expect(out).not.toContain(leak);
    expect(out).toContain("postgresql://[redacted]@db.internal");
  });
  it("az ok-lánc (cause) is redaktálva", () => {
    const e = new Error("külső", { cause: new Error("belső token=zzzz9999") });
    expect(JSON.stringify(redact({ error: e }))).not.toContain("zzzz9999");
  });
  it("mély szerkezet: nyers érték helyett [truncated]", () => {
    const deep = { a: { b: { c: { d: { e: { password: "mélyen", x: 1 } } } } } };
    const out = JSON.stringify(redact(deep));
    expect(out).not.toContain("mélyen");
    expect(out).toContain("[truncated]");
  });
  it("a naplóüzenet szövege is tisztítva", () => {
    const line = formatLog("error", "login failed for vevo@example.com", {}, { NODE_ENV: "production" });
    expect(line).not.toContain("vevo@example.com");
  });
  it("ártalmatlan szöveg változatlan", () => {
    expect(redact("12 teszt sikeres, kosár: 3 tétel")).toBe("12 teszt sikeres, kosár: 3 tétel");
  });
});
