import { describe, expect, it } from "vitest";
import { z } from "zod";
import { requiredInt, requiredNumber } from "./util";

describe("űrlap számmezők", () => {
  it("üres mező NEM lesz 0 (díjaknál veszélyes lenne)", () => {
    const s = z.object({ price: requiredInt(0) });
    expect(s.safeParse({ price: "" }).success).toBe(false);
    expect(s.safeParse({ price: "  " }).success).toBe(false);
    expect(s.safeParse({}).success).toBe(false);
    expect(s.safeParse({ price: "abc" }).success).toBe(false);
    expect(s.parse({ price: "0" }).price).toBe(0);
    expect(s.parse({ price: " 14900 " }).price).toBe(14_900);
  });
  it("határok és tizedes", () => {
    expect(requiredInt(0, 90).safeParse("91").success).toBe(false);
    expect(requiredInt(0).safeParse("1.5").success).toBe(false);
    expect(requiredNumber(0, 60).parse("12,5")).toBe(12.5);
  });
});
