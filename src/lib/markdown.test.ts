import { describe, expect, it } from "vitest";
import { isSafeHref, renderMarkdown } from "./markdown";

describe("Markdown – engedélyezőlistás kimenet", () => {
  it("normál tartalom megmarad", () => {
    const h = renderMarkdown("## Cím\n\n**félkövér** és *dőlt*, [belső](/termekek), [külső](https://example.com)\n\n- egy\n- kettő\n\n| a | b |\n|---|---|\n| 1 | 2 |");
    expect(h).toContain("<h2>Cím</h2>");
    expect(h).toContain("<strong>félkövér</strong>");
    expect(h).toContain('<a href="/termekek">belső</a>');
    expect(h).toContain('<a href="https://example.com" rel="noopener noreferrer nofollow">külső</a>');
    expect(h).toContain("<table>");
  });

  const attacks: Array<[string, string]> = [
    ["script blokk", "<script>alert(1)</script>"],
    ["eseménykezelős kép", '<img src=x onerror="alert(1)">'],
    ["soron belüli HTML", "szöveg <a href=\"javascript:alert(1)\">x</a> vége"],
    ["svg onload", "<svg onload=alert(1)>"],
    ["iframe", "<iframe src=\"https://evil.example\"></iframe>"],
    ["javascript: link", "[katt](javascript:alert(1))"],
    ["vegyes kis/nagybetű", "[katt](JaVaScRiPt:alert(1))"],
    ["entitással kódolt séma", "[katt](javascript&#58;alert(1))"],
    ["data: link", "[katt](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)"],
    ["vbscript", "[katt](vbscript:msgbox(1))"],
    ["javascript: kép", "![x](javascript:alert(1))"],
    ["http kép (nem https)", "![x](http://evil.example/a.png)"],
    ["autolink javascript", "<javascript:alert(1)>"],
    ["referencia-link", "[x][r]\n\n[r]: javascript:alert(1)"],
    ["attribútum-kitörés", '[x](https://a.example/"onmouseover="alert(1))'],
  ];
  for (const [name, src] of attacks) {
    it(`semlegesítve: ${name}`, () => {
      const h = renderMarkdown(src);
      expect(h).not.toMatch(/<(script|img[^>]*onerror|svg|iframe|a href="javascript)/i);
      expect(h).not.toMatch(/href="\s*(javascript|data|vbscript):/i);
      expect(h).not.toMatch(/src="\s*(javascript|data|http:)/i);
      expect(h).not.toMatch(/<[a-z]+[^>]*\son\w+=/i);
    });
  }

  it("protokoll-relatív és vezérlőkarakteres címek tiltva", () => {
    expect(isSafeHref("//evil.example")).toBe(false);
    expect(isSafeHref("java\tscript:alert(1)")).toBe(false);
    expect(isSafeHref(" javascript:alert(1)")).toBe(false);
    expect(isSafeHref("mailto:info@example.com")).toBe(true);
    expect(isSafeHref("#szakasz")).toBe(true);
  });

  it("https kép megmarad, alt escape-elve", () => {
    const h = renderMarkdown('![a "b"](https://cdn.example/x.webp)');
    expect(h).toContain('<img src="https://cdn.example/x.webp" alt="a &quot;b&quot;" loading="lazy">');
  });
});
