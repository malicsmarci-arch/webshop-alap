import { describe, expect, it } from "vitest";
import { normalizeStaticPath } from "./middleware";

describe("statikus JS-darabok útvonal-normalizálása (kódolt zárójel → ChunkLoadError ellen)", () => {
  it("%28/%29 → ( ), a többi kódolás (pl. %5B) változatlan", () => {
    expect(normalizeStaticPath("/_next/static/chunks/app/%28shop%29/termek/%5Bslug%5D/page-1.js")).toBe("/_next/static/chunks/app/(shop)/termek/%5Bslug%5D/page-1.js");
    expect(normalizeStaticPath("/_next/static/chunks/app/%28SHOP%29/a.js")).toBe("/_next/static/chunks/app/(SHOP)/a.js");
    expect(normalizeStaticPath("/_next/static/chunks/a.js")).toBe("/_next/static/chunks/a.js");
    expect(normalizeStaticPath("/_next/static/%2e%2e/x")).toBe("/_next/static/%2e%2e/x"); // pont-kódolás nem dekódolódik
  });
});
