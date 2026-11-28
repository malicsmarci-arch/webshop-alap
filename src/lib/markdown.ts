import { Marked, type Tokens } from "marked";

/**
 * Markdown → HTML, engedélyezőlistás (allowlist) kimenettel.
 *
 * A forrás belső (admin által szerkesztett) tartalom, de egy átvett admin-fiók vagy egy hibás
 * import ne futtathasson kódot a vásárlók böngészőjében. Ezért:
 * - nyers HTML soha nem kerül a kimenetbe: a blokk- és soron belüli HTML-t szövegként escape-eljük;
 * - linkek: csak http(s), mailto, tel, relatív (`/…`) és horgony (`#…`) cím; minden más
 *   (javascript:, data:, vbscript:, protokoll-relatív `//…` stb.) szöveggé válik;
 * - külső link `rel="noopener noreferrer nofollow"`;
 * - képek: csak https vagy relatív (`/…`) forrás.
 * A HTML-t kizárólag a marked saját renderelője állítja elő, attribútum-escape-eléssel.
 */
const SAFE_LINK = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i;
const SAFE_IMG = /^(https:\/\/|\/(?!\/))/i;

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** A böngésző a címből kiszűri a vezérlőkaraktereket és szóközöket („java\tscript:”) – mi is. */
const normalizeUrl = (href: string) => href.replace(/[\u0000- \u007f-\u009f]/g, "");

export function isSafeHref(href: string): boolean {
  return SAFE_LINK.test(normalizeUrl(href));
}

const md = new Marked({ async: false, gfm: true, breaks: false });
md.use({
  renderer: {
    html(token: Tokens.HTML | Tokens.Tag) {
      return escapeHtml(token.text);
    },
    link(token: Tokens.Link) {
      const text = this.parser.parseInline(token.tokens);
      const href = normalizeUrl(token.href);
      if (!SAFE_LINK.test(href)) return text;
      const external = /^https?:\/\//i.test(href);
      const title = token.title ? ` title="${escapeHtml(token.title)}"` : "";
      return `<a href="${escapeHtml(href)}"${title}${external ? ' rel="noopener noreferrer nofollow"' : ""}>${text}</a>`;
    },
    image(token: Tokens.Image) {
      const src = normalizeUrl(token.href);
      if (!SAFE_IMG.test(src)) return escapeHtml(token.text);
      const title = token.title ? ` title="${escapeHtml(token.title)}"` : "";
      return `<img src="${escapeHtml(src)}" alt="${escapeHtml(token.text)}"${title} loading="lazy">`;
    },
  },
});

export function renderMarkdown(source: string): string {
  return md.parse(source) as string;
}
