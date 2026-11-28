import { describe, expect, it } from "vitest";
import { BRAND, divisionName } from "@/config/brand";
import { divisionForTemplate, renderEmail } from "./render";

describe("márkás e-mail-sablon", () => {
  it("fejlécben a márka, üzletághoz rendelt sablonnál az almárka", () => {
    expect(divisionForTemplate("order_confirmation")).toBe("shop");
    expect(divisionForTemplate("partner_approved")).toBe("pro");
    expect(divisionForTemplate("ismeretlen")).toBeNull();
    const { html, text } = renderEmail("Partnerfiók", ["Szöveg"], undefined, "pro");
    expect(html).toContain(BRAND.name);
    expect(html).toContain("Pro");
    expect(text.startsWith(divisionName("pro"))).toBe(true);
    expect(html).toContain("nem került kiküldésre");
  });
  it("a felhasználói tartalmat escape-eli", () => {
    const { html } = renderEmail("<b>x</b>", ['<script>alert(1)</script>'], { label: "Link", url: 'https://x.test/?a="b"' });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&quot;b&quot;");
  });
});
