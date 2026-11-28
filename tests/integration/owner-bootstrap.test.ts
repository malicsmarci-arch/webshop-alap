import { execFileSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";

const run = (args: string[], input: string) => {
  try {
    return { code: 0, out: execFileSync("npx", ["tsx", "scripts/ops/create-owner.ts", ...args], { env: process.env, encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"] }) };
  } catch (e) {
    const err = e as { status: number; stdout: string; stderr: string };
    return { code: err.status, out: `${err.stdout}${err.stderr}` };
  }
};
const email = `tulaj-${Math.random().toString(36).slice(2, 8)}@teszt.webshop.test`;

afterAll(async () => {
  await db.user.deleteMany({ where: { email } });
});

describe("első tulajdonosi fiók (owner:create)", () => {
  it("gyenge jelszót és hiányzó adatot elutasít; jelszó csak a bemenetről", () => {
    expect(run(["--email", email, "--name", "Teszt Tulaj"], "rovid").out).toMatch(/Gyenge jelszó/);
    expect(run(["--email", "nem-email", "--name", "X"], "Eros-jelszo-2026").out).toMatch(/Használat/);
    expect(run(["--email", email, "--name", "Teszt Tulaj"], "").out).toMatch(/szabványos bemeneten/);
  });

  it("létrehozza a nem demó tulajdonost, a második futás nem hoz létre újat", async () => {
    const first = run(["--email", email, "--name", "Teszt Tulaj"], "Eros-jelszo-2026\n");
    expect(first.code, first.out).toBe(0);
    const u = await db.user.findUniqueOrThrow({ where: { email } });
    expect(u).toMatchObject({ kind: "STAFF", staffRole: "OWNER", isDemo: false });
    expect(await db.auditLog.count({ where: { entityId: u.id, action: "owner.bootstrap" } })).toBe(1);
    const second = run(["--email", `masik-${email}`, "--name", "Másik"], "Eros-jelszo-2026");
    expect(second.code).not.toBe(0);
    expect(second.out).toMatch(/Már van aktív tulajdonosi fiók/);
    expect(await db.user.count({ where: { email: `masik-${email}` } })).toBe(0);
  });
});
