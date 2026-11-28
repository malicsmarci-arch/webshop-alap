import { describe, expect, it } from "vitest";
import { hashPassword, passwordIssues, verifyPassword } from "./password";

describe("jelszó – bcrypt 72 bájtos határa", () => {
  const base = "a1".repeat(36); // pontosan 72 bájt
  it("72 bájt még elfogadott, 73 már nem (beállításkor)", async () => {
    expect(passwordIssues(base)).toEqual([]);
    expect(passwordIssues(base + "x")).toContain("Legfeljebb 72 bájt (kb. 72 ékezet nélküli vagy 36 ékezetes karakter).");
    await expect(hashPassword(base + "x")).rejects.toThrow(/túl hosszú/);
  });
  it("bájtban mér: 40 ékezetes betű (80 bájt) elutasítva", () => {
    expect(passwordIssues("é".repeat(39) + "1").some((m) => m.includes("72 bájt"))).toBe(true);
  });
  it("a 72. bájt után eltérő jelszó nem lép be (nincs csonkolásos ütközés)", async () => {
    const hash = await hashPassword(base);
    expect(await verifyPassword(base, hash)).toBe(true);
    expect(await verifyPassword(base + "bármi", hash)).toBe(false);
  });
});
