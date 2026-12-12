// Loads thefreechart.com/chart with and without AdShield, clicks around, and reports
// ad requests, popup tabs, navigations away and any anti-adblock wall text.
import { chromium } from "playwright";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const EXT = new URL("../extension", import.meta.url).pathname;
const AD = /(al5sm|n6wxm|expensive-pollution|shameful-farm|abscloud|crypotential|asiafilm|bmcdn6|googlesyndication|doubleclick)\./;
const URL_ = "https://thefreechart.com/chart";

async function run(withExt) {
  const args = withExt ? [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] : [];
  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "adsh-")), {
    channel: "chromium", headless: true, args, viewport: { width: 1400, height: 900 } });
  const out = { adRequests: [], adOk: [], popups: [], navAway: [], wall: null, errors: [] };
  ctx.on("page", (p) => { if (p !== page) out.popups.push(p.url() || "about:blank"); });
  ctx.on("request", (r) => { if (AD.test(r.url())) out.adRequests.push(`${r.method()} ${r.resourceType()} ${r.url().slice(0, 90)}`); });
  ctx.on("requestfinished", async (r) => {
    if (!AD.test(r.url())) return;
    const resp = await r.response().catch(() => null);
    out.adOk.push(`${r.method()} ${resp?.status()} ${r.url().slice(0, 70)}`);
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on("framenavigated", (f) => { if (f === page.mainFrame() && !f.url().includes("thefreechart.com")) out.navAway.push(f.url()); });
  await page.goto(URL_, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(8000);
  for (let i = 0; i < 4; i++) { await page.mouse.click(500 + i * 60, 450); await page.waitForTimeout(1500); }
  await page.waitForTimeout(3000);
  for (const p of ctx.pages()) if (p !== page && !out.popups.includes(p.url())) out.popups.push(p.url());
  const text = await page.evaluate(() => document.body?.innerText || "").catch(() => "");
  const m = text.match(/.{0,80}(ad ?block|blocker|disable your|whitelist|allowlist).{0,80}/i);
  out.wall = m ? m[0] : null;
  out.title = await page.title().catch(() => "");
  out.finalUrl = page.url();
  out.streak = await page.evaluate(() => localStorage.getItem("bv_ad_block_streak")).catch(() => null);
  await page.screenshot({ path: `shot-${withExt ? "with" : "without"}.png` });
  await ctx.close();
  return out;
}
const mode = process.argv[2];
for (const w of mode === "with" ? [true] : mode === "without" ? [false] : [false, true]) {
  const r = await run(w);
  console.log(`\n===== ${w ? "WITH AdShield" : "WITHOUT extension"} =====`);
  console.log(JSON.stringify({ ...r, adRequests: r.adRequests.slice(0, 25), adOk: r.adOk.slice(0, 25) }, null, 1));
}
