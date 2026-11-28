/**
 * Márkás e-mail-sablon – tiszta függvények (nincs I/O), unit teszttel.
 */
import { BRAND, DIVISIONS, type DivisionKey } from "@/config/brand";

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Sablonnév → üzletág (a levél fejlécében az almárka jelenik meg) */
const TEMPLATE_DIVISION: Array<[RegExp, DivisionKey]> = [
  [/^(partner|b2b)/, "pro"],
  [/^(order|payment|shipping|return|rma)/, "shop"],
];

export function divisionForTemplate(template: string): DivisionKey | null {
  return TEMPLATE_DIVISION.find(([re]) => re.test(template))?.[1] ?? null;
}

/**
 * Egységes márkás e-mail-sablon. Csak táblázat + inline stílus (levelezőkliens-
 * kompatibilis), a wordmark szövegként (SVG-t sok kliens nem jelenít meg).
 */
export function renderEmail(title: string, paragraphs: string[], cta?: { label: string; url: string }, division: DivisionKey | null = null): { html: string; text: string } {
  const t = BRAND.theme;
  const div = division ? DIVISIONS[division] : null;
  const wordmark = `<span style="font-family:Arial,Helvetica,sans-serif;font-size:15px;letter-spacing:.42em;color:${t.ink};font-weight:400">${esc(BRAND.name)}</span>${div ? `<span style="font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:.32em;color:${div.accent};font-weight:700;padding-left:10px;text-transform:uppercase">${esc(div.suffix)}</span>` : ""}`;
  const html = `<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;background:${t.paper};padding:28px 12px;color:${t.ink}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border:1px solid ${t.line};border-radius:14px">
<tr><td style="padding:26px 36px;border-bottom:1px solid ${t.line}">${wordmark}</td></tr>
<tr><td style="padding:32px 36px 8px 36px">
<h1 style="margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:28px;line-height:1.2;color:${t.ink}">${esc(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#2c2b29">${esc(p)}</p>`).join("")}
${cta ? `<p style="margin:26px 0 8px 0"><a href="${esc(cta.url)}" style="display:inline-block;background:${t.ink};color:#ffffff;padding:13px 24px;border-radius:999px;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:14px">${esc(cta.label)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:24px 36px 30px 36px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:${t.muted}">
${esc(div ? `${BRAND.name} ${div.suffix} – ${div.label}` : BRAND.taglineShort)}<br>
${esc(BRAND.domain)} (nincs élesítve)<br>
<span style="color:#8a5a0e">Fejlesztői környezetben rögzített DEMÓ üzenet – nem került kiküldésre.</span>
</td></tr></table></td></tr></table></body></html>`;
  const text = [`${BRAND.name}${div ? " " + div.suffix : ""}`, title, ...paragraphs, cta ? `${cta.label}: ${cta.url}` : "", "—", "DEMÓ üzenet – nem került kiküldésre."].filter(Boolean).join("\n\n");
  return { html, text };
}

