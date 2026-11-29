/**
 * A megosztási kép (public/og.png, 1200×630) előállítása a márka betűivel és színeivel.
 * Futtatás: node scripts/make-og.mjs  – akkor kell újra, ha a név vagy a szlogen változik.
 */
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

const font = (p) => pathToFileURL(path.resolve("node_modules", p)).href;
const html = `<!doctype html><html lang="hu"><head><meta charset="utf-8"><style>
@font-face{font-family:F;src:url(${font("@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2")});font-weight:100 900;unicode-range:U+0000-00FF}
@font-face{font-family:F;src:url(${font("@fontsource-variable/fraunces/files/fraunces-latin-ext-opsz-normal.woff2")});font-weight:100 900;unicode-range:U+0100-02FF}
@font-face{font-family:S;src:url(${font("@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2")});font-weight:400 700;unicode-range:U+0000-00FF}
@font-face{font-family:S;src:url(${font("@fontsource-variable/instrument-sans/files/instrument-sans-latin-ext-wght-normal.woff2")});font-weight:400 700;unicode-range:U+0100-02FF}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#1e3b2c;color:#fff;font-family:S;padding:72px 80px;display:flex;flex-direction:column;justify-content:space-between;position:relative;overflow:hidden}
.brand{display:flex;align-items:center;gap:16px;font-family:F;font-size:38px}
h1{font-family:F;font-weight:400;font-size:92px;line-height:.98;letter-spacing:-.028em;max-width:900px}
p{font-size:32px;color:rgba(255,255,255,.85)}
.leaf{position:absolute;right:-40px;top:-30px;width:420px;opacity:.16}
.dot{display:inline-block;width:18px;height:18px;border-radius:99px;background:#f4c93e;margin-right:14px}
</style></head><body>
<svg class="leaf" viewBox="0 0 32 32"><path d="M16 29C7.500 23.500 5 14.500 16 3c11 11.500 8.500 20.500 0 26Z" fill="#fff"/></svg>
<div class="brand"><svg width="44" height="44" viewBox="0 0 32 32"><path d="M16 29C7.500 23.500 5 14.500 16 3c11 11.500 8.500 20.500 0 26Z" fill="#f4c93e"/><path d="M16 27V11" stroke="#1e3b2c" stroke-width="1.6" stroke-linecap="round"/></svg>Szilvia kertje</div>
<h1>Rendben tartom a kertjét.</h1>
<p><span class="dot"></span>Kertgondozás Keszthelyen és a Balaton nyugati partján</p>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
// fájlból töltjük be, hogy a helyi betűfájlok (file://) betölthetők legyenek
const file = path.join(mkdtempSync(path.join(tmpdir(), "og-")), "og.html");
writeFileSync(file, html);
await page.goto(pathToFileURL(file).href, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "public/og.png" });
await browser.close();
console.log("public/og.png kész");
