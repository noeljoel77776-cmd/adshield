// AdShield service worker: cleans up popunder tabs and reverts forced redirects that the
// network rules blocked, and manages user-added domains / per-site pause.

const BLOCKED = "net::ERR_BLOCKED_BY_CLIENT";
const DYN_BASE = 1000;     // dynamic "block domain" rules
const PAUSE_BASE = 5000;   // dynamic "pause on site" allow rules

async function bump(key) {
  const { stats = {} } = await chrome.storage.local.get("stats");
  stats[key] = (stats[key] || 0) + 1;
  await chrome.storage.local.set({ stats });
}

// A tab whose top-level navigation was blocked by our rules = popunder or forced redirect.
chrome.webNavigation.onErrorOccurred.addListener(async (d) => {
  if (d.frameId !== 0 || d.error !== BLOCKED) return;
  try {
    const tab = await chrome.tabs.get(d.tabId);
    const fresh = !tab.url || tab.url === "about:blank" || tab.url === d.url;
    if (tab.openerTabId !== undefined && fresh) {
      await chrome.tabs.remove(d.tabId);          // popunder tab -> close it
      await bump("popunders");
    } else {
      await chrome.tabs.goBack(d.tabId).catch(() => {});   // redirect -> back to the page
      await bump("redirects");
    }
  } catch {}
});

// --- messages from the popup ---
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  (async () => {
    if (msg.type === "state") {
      const { stats = {}, custom = [], paused = [] } = await chrome.storage.local.get(["stats", "custom", "paused"]);
      let matched = 0;
      try {
        const r = await chrome.declarativeNetRequest.getMatchedRules({ tabId: msg.tabId });
        matched = r.rulesMatchedInfo.length;
      } catch {}
      reply({ stats, custom, paused, matched });
    } else if (msg.type === "addDomain") {
      const d = String(msg.domain || "").trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return reply({ ok: false, error: "Not a domain" });
      const { custom = [] } = await chrome.storage.local.get("custom");
      if (!custom.includes(d)) custom.push(d);
      await chrome.storage.local.set({ custom });
      await syncDynamic();
      reply({ ok: true });
    } else if (msg.type === "removeDomain") {
      const { custom = [] } = await chrome.storage.local.get("custom");
      await chrome.storage.local.set({ custom: custom.filter((x) => x !== msg.domain) });
      await syncDynamic();
      reply({ ok: true });
    } else if (msg.type === "togglePause") {
      const { paused = [] } = await chrome.storage.local.get("paused");
      const next = paused.includes(msg.host) ? paused.filter((h) => h !== msg.host) : [...paused, msg.host];
      await chrome.storage.local.set({ paused: next });
      await syncDynamic();
      reply({ ok: true, paused: next.includes(msg.host) });
    }
  })();
  return true;
});

async function syncDynamic() {
  const { custom = [], paused = [] } = await chrome.storage.local.get(["custom", "paused"]);
  const old = await chrome.declarativeNetRequest.getDynamicRules();
  const add = [];
  if (custom.length) {
    add.push({ id: DYN_BASE, priority: 2, action: { type: "redirect", redirect: { extensionPath: "/noop.js" } },
      condition: { requestDomains: custom, resourceTypes: ["script"], requestMethods: ["get"] } });
    add.push({ id: DYN_BASE + 1, priority: 1, action: { type: "block" },
      condition: { requestDomains: custom, resourceTypes: ["main_frame", "sub_frame", "image", "xmlhttprequest", "ping", "media", "other"],
                   requestMethods: ["get", "post"] } });
  }
  paused.forEach((host, i) => add.push({ id: PAUSE_BASE + i, priority: 100, action: { type: "allowAllRequests" },
    condition: { requestDomains: [host], resourceTypes: ["main_frame", "sub_frame"] } }));
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map((r) => r.id), addRules: add });
}

chrome.runtime.onInstalled.addListener(syncDynamic);
