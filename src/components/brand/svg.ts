import { BRAND, DIVISIONS, type DivisionKey } from "@/config/brand";

/**
 * Önálló SVG-logók előállítása (OG-kép, ikon). Egyszerű, szövegalapú logó a márkanévből –
 * a saját logóra cserélhető (vagy statikus fájllal helyettesíthető).
 */
export interface LogoSvgOptions {
  color?: string;
  accent?: string;
  variant?: "full" | "mark" | "wordmark";
  division?: DivisionKey | null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FONT = "Georgia, 'Times New Roman', serif";

/** Jelkép: kör a márkanév kezdőbetűjével. */
export function markShapes(color: string, accent: string): string {
  return `<circle cx="24" cy="24" r="21" fill="none" stroke="${color}" stroke-width="2"/><circle cx="36" cy="12" r="4" fill="${accent}"/><path d="M15 31c3-9 6-13 9-13s6 4 9 13" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`;
}

export function logoSvg(opts: LogoSvgOptions = {}): string {
  const color = opts.color ?? BRAND.theme.ink;
  const accent = opts.accent ?? BRAND.theme.bronze;
  const variant = opts.variant ?? "full";
  const label = `${BRAND.name}${opts.division ? " " + DIVISIONS[opts.division].suffix : ""}`;
  const parts: string[] = [];
  let x = 0;
  if (variant !== "wordmark") {
    parts.push(markShapes(color, accent));
    x = 60;
  }
  let width = 48;
  if (variant !== "mark") {
    parts.push(`<text x="${x}" y="33" font-family="${FONT}" font-size="28" letter-spacing="3" fill="${color}">${esc(BRAND.name)}</text>`);
    width = x + Math.round(BRAND.name.length * 19);
    if (opts.division) {
      parts.push(`<text x="${width + 14}" y="31" font-family="${FONT}" font-size="14" letter-spacing="4" fill="${opts.accent ?? DIVISIONS[opts.division].accent}">${esc(DIVISIONS[opts.division].suffix.toUpperCase())}</text>`);
      width += 14 + DIVISIONS[opts.division].suffix.length * 12;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width + 4} 48" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>${parts.join("")}</svg>`;
}

/** Ikon (favicon): jelkép lekerekített négyzeten */
export function iconSvg(bg: string = BRAND.theme.ink, fg: string = BRAND.theme.paper, accent = "#9fd0cc"): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="10" fill="${bg}"/>${markShapes(fg, accent)}</svg>`;
}
