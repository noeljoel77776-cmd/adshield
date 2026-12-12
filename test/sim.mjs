// Runs the site's own ad tags / detector probes / popunder calls inside thefreechart.com with AdShield loaded.
import { chromium } from "playwright";
import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const EXT = new URL("../extension", import.meta.url).pathname;
const withExt = process.argv[2] !== "without";
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "adsh-")), { channel: "chromium", headless: true,
  args: withExt ? [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] : [] });
const page = ctx.pages()[0];
const popups = []; ctx.on("page", (p) => popups.push(p));
await page.goto("https://thefreechart.com/chart", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
const res = await page.evaluate(async () => {
  const r = {};
  const head = async (u, mode) => { try { const x = await fetch(u, { method: "HEAD", mode, cache: "no-store" }); return `ok len=${x.headers.get("content-length")}`; } catch (e) { return "FAILED " + e.message; } };
  // Detector #1 (needs content-length > 40000) and #2 (no-cors HEAD to asiafilm favicon).
  r.detectorGoogle = await head("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js", "cors");
  r.detectorAsiafilm = await head("https://asiafilm.org/favicon.ico?v=" + Date.now(), "no-cors");
  // The site's Monetag / HilltopAds / Adsterra script tags: onload (good) vs onerror (counts toward the wall).
  const load = (src) => new Promise((res) => { const s = document.createElement("script"); s.dataset.zone = "1";
    s.src = src; s.onload = () => res("onload"); s.onerror = () => res("onerror"); document.head.appendChild(s); setTimeout(() => res("timeout"), 10000); });
  r.monetagTag = await load("https://al5sm.com/tag.min.js");
  r.monetagVignette = await load("https://n6wxm.com/vignette.min.js");
  r.adsterra = await load("https://crypotential.com/92/78/9e/92789e92014b384896e2bdd2137c669a.js");
  r.hilltop = await load("https://expensive-pollution.com/c-DP9S6wb.2j5vlRS/W/Qt9zNfzdUt4bMMzVYv3NNZyb0_3fN-T/gQzCNDjtg/xK");
  // Popunder attempts the way the site/ad code does them.
  r.openDirectLink = String(window.open("https://asiafilm.org/4/bb8c86291890c160c136069254689691", "_blank"));
  r.openBlank = String(window.open("about:blank", "_blank"));
  const a = document.createElement("a"); a.href = "https://example.com/promo"; a.target = "_blank"; document.body.appendChild(a); a.click();
  r.openSameSite = typeof window.open; // just confirm site still works
  return r;
});
await page.waitForTimeout(3000);
// Real user click on a real link must still work.
await page.evaluate(() => { const a = document.createElement("a"); a.id = "real"; a.href = "https://example.org/"; a.target = "_blank";
  a.textContent = "real link"; Object.assign(a.style, { position: "fixed", top: "5px", left: "5px", zIndex: 99999, background: "#fff", padding: "10px" }); document.body.appendChild(a); });
await page.click("#real", { force: true, timeout: 5000 }).catch(() => {}); await page.waitForTimeout(2500);
res.popupTabs = ctx.pages().filter((p) => p !== page).map((p) => p.url());
res.stillOnSite = page.url();
console.log(withExt ? "WITH AdShield" : "WITHOUT extension", JSON.stringify(res, null, 1));
await ctx.close();
