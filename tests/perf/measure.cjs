/**
 * Egyszerű teljesítménymérés éles buildre (next start): TTFB, FCP, LCP, CLS, átvitt JS/összes bájt.
 * Használat: node tests/perf/measure.cjs http://localhost:3200
 * Mobil profil: Pixel 7 + 4x CPU lassítás + "Fast 4G" hálózat (Chrome DevTools Protocol).
 */
const { chromium, devices } = require("playwright");
const base = process.argv[2] ?? "http://localhost:3200";
const pages = ["/", "/termekek", "/termek/keramia-bogre-3dl", "/partnereknek", "/utmutatok/rendeles-menete"];

(async () => {
  const browser = await chromium.launch();
  const rows = [];
  for (const profile of ["desktop", "mobile"]) {
    const ctx = await browser.newContext(profile === "mobile" ? { ...devices["Pixel 7"] } : { viewport: { width: 1366, height: 900 } });
    await ctx.addInitScript(() => {
      localStorage.setItem("ws_consent", "necessary");
      window.__lcp = 0; window.__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
    });
    for (const path of pages) {
      const page = await ctx.newPage();
      if (profile === "mobile") {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 60, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
      }
      let js = 0, total = 0;
      page.on("response", async (r) => { try { const len = Number(r.headers()["content-length"] ?? (await r.body()).length); total += len; if (r.url().endsWith(".js") || r.request().resourceType() === "script") js += len; } catch {} });
      await page.goto(base + path, { waitUntil: "networkidle" }); // első betöltés (cache melegítés nélkül)
      await page.waitForTimeout(800);
      const m = await page.evaluate(() => { const n = performance.getEntriesByType("navigation")[0]; const fcp = performance.getEntriesByName("first-contentful-paint")[0]; return { ttfb: Math.round(n.responseStart), fcp: Math.round(fcp?.startTime ?? 0), lcp: Math.round(window.__lcp), cls: Math.round(window.__cls * 1000) / 1000 }; });
      rows.push({ profile, path, ...m, jsKB: Math.round(js / 1024), totalKB: Math.round(total / 1024) });
      await page.close();
    }
    await ctx.close();
  }
  await browser.close();
  console.table(rows);
})();
