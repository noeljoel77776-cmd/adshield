// AdShield in-page guard (MAIN world, document_start, every frame).
// Stops popunders/new-tab ads that are opened from page scripts, while leaving real links,
// buttons and logins working.
(() => {
  if (window.__adshieldGuard) return;
  window.__adshieldGuard = true;
  const AD = window.__adshieldDomains || [];
  delete window.__adshieldDomains;

  const hostOf = (url) => { try { return new URL(url, location.href).hostname.toLowerCase(); } catch { return ""; } };
  const isAd = (url) => { const h = hostOf(url); return !!h && AD.some((d) => h === d || h.endsWith("." + d)); };
  const site = (h) => h.split(".").slice(-2).join(".");
  const sameSite = (url) => { const h = hostOf(url); return !h || site(h) === site(location.hostname); };

  // Remember the last real (trusted) click and whether it was on something meant to be clicked.
  let lastClick = { t: 0, interactive: false, href: "" };
  const INTERACTIVE = 'a[href], button, [role="button"], [role="link"], [role="menuitem"], input, select, label, summary';
  addEventListener("click", (e) => {
    if (!e.isTrusted) {
      // Scripted clicks on links to ad networks (classic popunder trick).
      const a = e.target?.closest?.("a[href]");
      if (a && (isAd(a.href) || (a.target === "_blank" && !sameSite(a.href)))) {
        e.preventDefault(); e.stopImmediatePropagation(); report("scripted-click", a.href);
      }
      return;
    }
    const el = e.target?.closest?.(INTERACTIVE);
    lastClick = { t: Date.now(), interactive: !!el, href: el?.href || "" };
  }, true);

  const report = (kind, url) => {
    console.debug("[AdShield] blocked", kind, url);
  };

  // window.open guard.
  const realOpen = window.open;
  const guardedOpen = function (url, target, features) {
    const u = url == null ? "" : String(url);
    const recent = Date.now() - lastClick.t < 1500;
    let allow;
    if (u && isAd(u)) allow = false;                              // never open ad networks
    else if (u && sameSite(u) && u !== "about:blank") allow = true; // own-site popups are fine
    else allow = recent && lastClick.interactive;                 // cross-site only from a real button/link
    if (!allow) { report("window.open", u || "about:blank"); return null; }
    return realOpen.call(this, url, target, features);
  };
  guardedOpen.toString = () => realOpen.toString();
  try { Object.defineProperty(window, "open", { value: guardedOpen, writable: true, configurable: true }); }
  catch { window.open = guardedOpen; }

  // Programmatic <a>.click() to ad networks / off-site new tabs without a real click.
  const realAClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    const recent = Date.now() - lastClick.t < 1500;
    if (isAd(this.href) || (this.target === "_blank" && !sameSite(this.href) && !(recent && lastClick.interactive))) {
      report("anchor.click", this.href); return;
    }
    return realAClick.call(this);
  };

  // Forms submitted to ad networks (another popunder variant).
  const realSubmit = HTMLFormElement.prototype.submit;
  HTMLFormElement.prototype.submit = function () {
    if (isAd(this.action)) { report("form.submit", this.action); return; }
    return realSubmit.call(this);
  };
})();
