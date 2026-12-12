const $ = (id) => document.getElementById(id);
const send = (m) => chrome.runtime.sendMessage(m);
let tab, host = "";

async function render() {
  const s = await send({ type: "state", tabId: tab?.id });
  $("matched").textContent = s.matched;
  $("popunders").textContent = s.stats.popunders || 0;
  $("redirects").textContent = s.stats.redirects || 0;
  const paused = host && s.paused.includes(host);
  $("pause").textContent = !host ? "Not available on this page" : paused ? `Resume on ${host}` : `Pause on ${host}`;
  $("pause").disabled = !host;
  $("pause").classList.toggle("paused", !!paused);
  $("custom").replaceChildren(...s.custom.map((d) => {
    const li = document.createElement("li"); li.textContent = d;
    const b = document.createElement("button"); b.textContent = "✕"; b.title = "Remove";
    b.onclick = async () => { await send({ type: "removeDomain", domain: d }); render(); };
    li.append(b); return li;
  }));
}

(async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { const u = new URL(tab.url); if (/^https?:$/.test(u.protocol)) host = u.hostname; } catch {}
  $("host").textContent = host;
  $("pause").onclick = async () => { await send({ type: "togglePause", host }); chrome.tabs.reload(tab.id); render(); };
  $("add").onclick = async () => {
    const r = await send({ type: "addDomain", domain: $("dom").value });
    if (r.ok) { $("dom").value = ""; render(); } else alert(r.error);
  };
  render();
})();
