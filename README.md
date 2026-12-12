# AdShield

Chrome MV3 extension: blocks ads, popunder tabs and forced redirects **without** tripping
anti-adblock walls (built against thefreechart.com's detector, works on any site).

- Ad scripts (GET) → redirected to an empty `noop.js`, so pages see `onload`, never `onerror`.
- HEAD probes (what detectors use) are left alone.
- Ad iframes → empty page; ad pixels/XHR blocked; ad-network main-frame loads blocked, and the
  service worker closes the popunder tab or goes back from the redirect.
- In-page guard (MAIN world): `window.open`, scripted `<a>.click()` and `form.submit()` to
  ad networks or off-site without a real click on a link/button are refused.
- Popup: blocked count, pause per site, add your own domains.

Install: chrome://extensions → Developer mode → Load unpacked → `~/AdShield/extension`.
Edit `extension/domains.mjs`, then `node extension/build-rules.mjs` to regenerate rules.
Tests (Playwright Chromium): `cd test && node sim.mjs with|without` and `node run.mjs`.
