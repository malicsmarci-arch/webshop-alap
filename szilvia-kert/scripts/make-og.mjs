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
const photo = pathToFileURL(path.resolve("src/assets/hero-balaton.jpg")).href;
const html = `<!doctype html><html lang="hu"><head><meta charset="utf-8"><style>
@font-face{font-family:O;src:url(${font("@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2")});font-weight:100 900;unicode-range:U+0000-00FF}
@font-face{font-family:O;src:url(${font("@fontsource-variable/outfit/files/outfit-latin-ext-wght-normal.woff2")});font-weight:100 900;unicode-range:U+0100-02FF}
@font-face{font-family:C;src:url(${font("@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2")});font-weight:400 700;unicode-range:U+0000-00FF}
@font-face{font-family:C;src:url(${font("@fontsource-variable/caveat/files/caveat-latin-ext-wght-normal.woff2")});font-weight:400 700;unicode-range:U+0100-02FF}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;color:#fff;font-family:O;position:relative;overflow:hidden;background:#152b20 url(${photo}) center/cover}
.shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(21,43,32,.93) 0%,rgba(21,43,32,.72) 52%,rgba(21,43,32,.15) 100%)}
.in{position:absolute;inset:0;padding:70px 80px;display:flex;flex-direction:column;justify-content:space-between}
.brand{display:flex;align-items:center;gap:14px;font-weight:700;font-size:44px;letter-spacing:-.02em}
h1{font-weight:700;font-size:84px;line-height:1.02;letter-spacing:-.03em;max-width:780px}
.s{font-family:C;font-weight:600;font-size:60px;color:#f4c93e;margin-top:6px}
p{font-size:32px;font-weight:500}
</style></head><body><div class="shade"></div><div class="in">
<div class="brand"><svg width="50" height="50" viewBox="0 0 32 32" fill="#f4c93e"><path d="M16 3c3.600 4.400 3.600 10.400 0 15.500C12.400 13.400 12.400 7.400 16 3Z"/><path d="M3.500 13.500c5.200.300 9.200 3.300 11 9.500-5.400.400-9.800-3-11-9.500Z"/><path d="M28.500 13.500c-5.200.300-9.200 3.300-11 9.500 5.400.400 9.800-3 11-9.500Z"/></svg>Silvania kert</div>
<div><h1>Gondozott, élhető kert</h1><div class="s">Szakértelemmel, szívvel.</div></div>
<p>Kertfenntartás és kertépítés · Keszthely és a Balaton környéke</p>
</div></body></html>`;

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
