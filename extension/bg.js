/* Vesper ShowBox helper — the same idea as the Fire TV and laptop apps.
   ShowBox asks every visitor to prove they're human and keeps the pass it gives for its own pages only, so a
   website (Vesper) can't read ShowBox. This helper keeps a small, minimized ShowBox window and asks ShowBox for
   pages from inside it — exactly like you browsing ShowBox — then hands them to Vesper.
   If ShowBox wants you to tick "I'm human", that window comes forward; once you're through it minimizes again.
   Only Vesper's own page may use it, and only for ShowBox's address. The window closes after 2 minutes unused. */
const VESPER = "https://ayushman09122004.github.io/vesper/";   // (a test copy also allows a local address)
const HOSTS = /^https:\/\/(www\.)?showbox\.media\//i;
const HOME = "https://www.showbox.media/";
const WALL = /just a moment|attention required|security (check|verification)|not a bot|verify(ing)? (you are|that you are) (a )?human|checking (your|the) browser|one more step/i;

async function saved() { return (await chrome.storage.session.get("w")).w || null; }
async function save(w) { await chrome.storage.session.set({ w }); }

function loaded(tabId) {
  return new Promise((resolve) => {
    const t = setTimeout(done, 15000);
    function on(id, info) { if (id === tabId && info.status === "complete") done(); }
    function done() { clearTimeout(t); chrome.tabs.onUpdated.removeListener(on); resolve(); }
    chrome.tabs.onUpdated.addListener(on);
    chrome.tabs.get(tabId).then((tb) => { if (tb.status === "complete") done(); }, done);
  });
}

// the helper's ShowBox window: made when needed (minimized), reused while it lives
async function helperTab() {
  const w = await saved();
  if (w) {
    try { const tb = await chrome.tabs.get(w.tab); if (tb && HOSTS.test(tb.url || tb.pendingUrl || "")) return tb.id; } catch (e) {}
  }
  const win = await chrome.windows.create({ url: HOME + "robots.txt", type: "popup", state: "minimized", focused: false });
  const tab = win.tabs[0].id;
  await save({ win: win.id, tab });
  await loaded(tab);
  return tab;
}
async function closeLater() { await chrome.alarms.create("close", { delayInMinutes: 2 }); }
chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== "close") return;
  const w = await saved(); await save(null);
  if (w) { try { await chrome.windows.remove(w.win); } catch (e) {} }
});
chrome.windows.onRemoved.addListener(async (id) => { const w = await saved(); if (w && w.win === id) await save(null); });

async function get(url) {
  const tab = await helperTab(); await closeLater();
  const [r] = await chrome.scripting.executeScript({
    target: { tabId: tab },
    func: (u) => fetch(u, { credentials: "include" })
      .then((res) => res.text().then((t) => ({ status: res.status, url: res.url || u, text: t })))
      .catch(() => ({ status: 0, url: u, text: null })),
    args: [url]
  });
  return (r && r.result) || { status: 0, url, text: null };
}

// ShowBox's check: the window comes forward on ShowBox's page; through = its real page shows
let checking = null;
async function check(url) {
  if (checking) return checking;
  checking = (async () => {
    const tab = await helperTab(); const w = await saved();
    await chrome.tabs.update(tab, { url });
    try { await chrome.windows.update(w.win, { state: "normal", focused: true, width: 560, height: 680 }); } catch (e) {}
    const ok = await new Promise((resolve) => {
      let n = 0;
      const t = setInterval(async () => {
        n++;
        let tb = null; try { tb = await chrome.tabs.get(tab); } catch (e) { clearInterval(t); return resolve(false); }   // you closed it
        if (n > 200) { clearInterval(t); return resolve(false); }   // 5 minutes
        if (tb.status !== "complete") return;
        try {
          const [r] = await chrome.scripting.executeScript({ target: { tabId: tab }, func: (re) => {
            const x = (document.title || "") + " " + ((document.body && document.body.innerText) || "").slice(0, 500);
            const c = new RegExp(re, "i").test(x) || !!document.querySelector("#challenge-form,.cf-turnstile,#cf-chl-widget,[name=cf-turnstile-response]");
            return !c && ((document.body && document.body.innerText) || "").length > 300;
          }, args: [WALL.source] });
          if (r && r.result) { clearInterval(t); resolve(true); }
        } catch (e) {}
      }, 1500);
    });
    try { const w2 = await saved(); if (w2) await chrome.windows.update(w2.win, { state: "minimized" }); } catch (e) {}
    await closeLater();
    return ok;
  })();
  try { return await checking; } finally { checking = null; }
}

// episode lists: JustWatch answers browsers' websites with "no", but answers this helper
const JW = "https://apis.justwatch.com/graphql";
async function jw(body) {
  try { const r = await fetch(JW, { method: "POST", headers: { "content-type": "application/json" }, body, credentials: "omit" });
    return { status: r.status, url: JW, text: await r.text() }; } catch (e) { return { status: 0, url: JW, text: null }; }
}

// ---------- FebBox: Vesper's own player uses your FebBox sign-in in this browser ----------
// Only these FebBox addresses: who you are, your files, a file's playable links and subtitles, and saving a share.
const FB = "https://www.febbox.com";
const FB_OK = /^\/console\/(user_info|file_list_ajax|file_more_info|video_quality_list|player|file_share_query|file_share_save)(\?|$)/;
const SUBFILE = /^https:\/\/[^\/]+\/[^?#]+\.(srt|vtt|ass|ssa)(\?|$)/i;   // FebBox's subtitle files (they live on other addresses)
async function fb(path, method, body) {
  if (typeof path === "string" && SUBFILE.test(path)) { try { const r = await fetch(path, { credentials: "omit" }); return { status: r.status, text: await r.text() }; } catch (e) { return { status: 0, text: null }; } }
  if (typeof path !== "string" || !FB_OK.test(path)) return null;
  try {
    const r = await fetch(FB + path, { method: method === "POST" ? "POST" : "GET", credentials: "include",
      headers: method === "POST" ? { "X-Requested-With": "XMLHttpRequest", "Content-Type": "application/x-www-form-urlencoded" } : { "X-Requested-With": "XMLHttpRequest" },
      body: method === "POST" ? String(body || "") : undefined });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { status: 0, text: null }; }
}
async function fbUser() { const r = await fb("/console/user_info"); try { const j = JSON.parse(r.text); return j && j.code === 1 && j.user ? j.user : null; } catch (e) { return null; } }
// signing in: FebBox's own page in a small window; it closes by itself once you're signed in
let signing = null;
async function fbSignIn() {
  if (await fbUser()) return true;
  if (signing) return signing;
  signing = (async () => {
    const win = await chrome.windows.create({ url: FB + "/login", type: "popup", width: 520, height: 720, focused: true });
    const ok = await new Promise((resolve) => {
      let n = 0;
      const t = setInterval(async () => {
        n++;
        try { await chrome.windows.get(win.id); } catch (e) { clearInterval(t); return resolve(!!(await fbUser())); }   // you closed it
        if (n > 300) { clearInterval(t); return resolve(false); }   // 10 minutes
        if (await fbUser()) { clearInterval(t); resolve(true); }
      }, 2000);
    });
    try { await chrome.windows.remove(win.id); } catch (e) {}
    return ok;
  })();
  try { return await signing; } finally { signing = null; }
}

// ---------- subtitles: your SubDL / OpenSubtitles / Wyzie keys live here, never on the website ----------
importScripts("subsearch.js");
async function keys() { return (await chrome.storage.local.get("subkeys")).subkeys || {}; }
async function subs(a) {
  a = a || {};
  if (a.act === "status") return VSS.has(await keys());
  if (a.act === "setKeys") {
    const k = a.keys || {}, cur = await keys(), out = {};
    ["osKey", "osUser", "osPass", "subdlKey", "wyzieKey"].forEach((n) => { const v = k[n] == null ? cur[n] : String(k[n]).trim().slice(0, 200); if (v) out[n] = v; });
    await chrome.storage.local.set({ subkeys: out }); return VSS.has(out);
  }
  if (a.act === "search") return VSS.search(await keys(), a.q || {});
  if (a.act === "download") { const buf = await VSS.download(await keys(), a.item); return { b64: VSS.b64(buf) }; }
  return null;
}

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  const from = (sender.url || (sender.tab && sender.tab.url) || "");
  if (!from.startsWith(VESPER) || !m) { reply(null); return false; }
  if (m.op === "fb") { fb(m.url, m.name, m.body).then(reply, () => reply(null)); return true; }
  if (m.op === "fbSignIn") { fbSignIn().then(reply, () => reply(false)); return true; }
  if (m.op === "subs") { let a = null; try { a = JSON.parse(m.body || "{}"); } catch (e) {} subs(a).then(reply, (e) => reply({ error: String((e && e.message) || e) })); return true; }
  if (m.op === "jw") { if (typeof m.body !== "string" || m.body.length > 20000) { reply(null); return false; } jw(m.body).then(reply, () => reply(null)); return true; }
  if (typeof m.url !== "string" || !HOSTS.test(m.url)) { reply(null); return false; }
  (m.op === "check" ? check(m.url) : get(m.url)).then(reply, () => reply(null));
  return true;   // answers later
});
