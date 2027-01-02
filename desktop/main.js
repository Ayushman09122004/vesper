/* Vesper for laptops (Windows / Mac / Linux).
   It shows the live web app (so every website update appears here by itself) and adds the one thing a website
   can't do: ShowBox. ShowBox asks every visitor to prove they're human, and keeps the pass it gives only for its
   own pages. So, like the Fire TV app:
     - you pass ShowBox's check once, in a window inside Vesper (it closes by itself when you're through);
     - Vesper then reads ShowBox through an invisible ShowBox page that uses your pass, exactly like you browsing it.
   The pass is saved in this app on this laptop (ShowBox ties it to the device), so each laptop asks once. */
const { app, BrowserWindow, ipcMain, shell, Menu, net, session, webFrameMain } = require("electron");
const { components } = require("electron");   // castLabs' Electron: Google's Widevine player (Netflix, Prime Video…)
const path = require("path");
const fs = require("fs");
require("./subsearch.js");   // globalThis.VSS: SubDL / OpenSubtitles / Wyzie (shared with the browser helper)

const SITE = process.env.VESPER_URL || "https://ayushman09122004.github.io/vesper/";   // (VESPER_URL: try a local copy)
const PASS_HOSTS = /(^|\.)showbox\.media$/i;          // sites read with your pass
const WALL = /just a moment|attention required|security (check|verification)|not a bot|verify(ing)? (you are|that you are) (a )?human|checking (your|the) browser|one more step/i;
let win = null;

function hostOf(u) { try { return new URL(u).hostname; } catch (e) { return ""; } }
function fromVesper(e) { try { return (e.senderFrame ? e.senderFrame.url : e.sender.getURL()).startsWith(SITE); } catch (x) { return false; } }

// ---------- the invisible ShowBox page ----------
const reader = { w: null, origin: "", ready: false, queue: [], close: null, giveUp: null };
function readerMake() {
  reader.w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, images: false } });
  reader.w.webContents.on("did-finish-load", () => {
    const u = reader.w && reader.w.webContents.getURL();
    if (u && reader.origin && u.startsWith(reader.origin)) { reader.ready = true; clearTimeout(reader.giveUp); readerDrain(); }
  });
  reader.w.on("closed", () => { reader.w = null; reader.origin = ""; reader.ready = false; });
}
function readerDrain() {
  const q = reader.queue.splice(0);
  q.forEach(({ url, resolve }) => {
    if (!reader.w) return resolve({ status: 0, url, text: null });
    reader.w.webContents.executeJavaScript(
      "fetch(" + JSON.stringify(url) + ",{credentials:'include'}).then(function(r){return r.text().then(function(t){return{status:r.status,url:r.url||" + JSON.stringify(url) + ",text:t};});}).catch(function(){return{status:0,url:" + JSON.stringify(url) + ",text:null};})", true)
      .then(resolve, () => resolve({ status: 0, url, text: null }));
  });
}
function readerGet(url) {
  return new Promise((resolve) => {
    let o; try { o = new URL(url).origin; } catch (e) { return resolve({ status: 0, url, text: null }); }
    if (!reader.w) readerMake();
    reader.queue.push({ url, resolve });
    if (o !== reader.origin) {
      reader.origin = o; reader.ready = false;
      reader.w.loadURL(o + "/robots.txt").catch(() => {});   // a tiny page on ShowBox's own address
      clearTimeout(reader.giveUp);
      reader.giveUp = setTimeout(() => { reader.queue.splice(0).forEach((r) => r.resolve({ status: 0, url: r.url, text: null })); reader.origin = ""; }, 15000);
    } else if (reader.ready) readerDrain();
    clearTimeout(reader.close);
    reader.close = setTimeout(() => { if (reader.w) reader.w.destroy(); }, 90000);   // gone after 1.5 min unused
  });
}

// ---------- ShowBox's check, shown once inside Vesper ----------
let checking = null;
function siteCheck(url, name) {
  if (checking) return checking;
  checking = new Promise((resolve) => {
    const w = new BrowserWindow({
      parent: win || undefined, modal: false, width: 560, height: 640, title: (name || "ShowBox") + " — quick check",
      backgroundColor: "#ffffff", autoHideMenuBar: true, minimizable: false,
      webPreferences: { sandbox: true, contextIsolation: true }
    });
    let done = false;
    const finish = (ok) => { if (done) return; done = true; clearInterval(t); if (!w.isDestroyed()) w.destroy(); checking = null; if (ok && reader.w) reader.w.destroy(); resolve(ok); };
    // through = the site shows its real page (not its check) and it has content
    const t = setInterval(() => {
      if (w.isDestroyed()) return finish(false);
      w.webContents.executeJavaScript("(function(){var x=(document.title||'')+' '+((document.body&&document.body.innerText)||'').slice(0,500);"
        + "var c=" + WALL.toString() + ".test(x)||!!document.querySelector('#challenge-form,.cf-turnstile,#cf-chl-widget,[name=cf-turnstile-response]');"
        + "return !c&&document.readyState==='complete'&&((document.body&&document.body.innerText)||'').length>300;})()", true)
        .then((ok) => { if (ok) finish(true); }, () => {});
    }, 1500);
    w.on("closed", () => finish(false));
    w.loadURL(url).catch(() => {});
  });
  return checking;
}

// When ShowBox turns away the quick read (its "just a moment" page), the page itself is opened in a hidden ShowBox
// window, exactly like you visiting it: ShowBox's automatic check usually finishes there by itself (and then the quick
// reads work again). Pages are opened one at a time.
const nav = { w: null, chain: Promise.resolve(), close: null };
function walled(r) { return r && (r.status === 403 || r.status === 503) && /just a moment|challenge-platform|cf-chl|turnstile|attention required|security verification/i.test(r.text || ""); }
function navGet(url) {
  const run = () => new Promise((resolve) => {
    if (!nav.w || nav.w.isDestroyed()) nav.w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
    const wc = nav.w.webContents; let code = 0, t = null, fin = false;
    const end = Date.now() + 20000;
    const onNav = (e, u, c) => { if (c) code = c; };
    const done = (r) => { if (fin) return; fin = true; clearInterval(t); try { wc.removeListener("did-navigate", onNav); } catch (x) {} resolve(r); };
    wc.on("did-navigate", onNav);
    wc.loadURL(url).catch(() => {});
    t = setInterval(() => {
      if (!nav.w || nav.w.isDestroyed()) return done({ status: 0, url, text: null });
      if (Date.now() > end + 4000) return done({ status: 0, url, text: null });
      wc.executeJavaScript("(function(){var b=document.body,h=document.documentElement,x=(document.title||'')+' '+((b&&b.innerText)||'').slice(0,500),"
        + "j=/json|plain/.test(document.contentType||'');return{ready:document.readyState,url:location.href,"
        + "wall:" + WALL.toString() + ".test(x)||!!document.querySelector('#challenge-form,.cf-turnstile,#cf-chl-widget,[name=cf-turnstile-response]'),"
        + "text:j?((b&&b.innerText)||''):(h?h.outerHTML:'')};})()", true)
        .then((r) => { if (!r || r.ready !== "complete" || r.url === "about:blank") return;
          if (!r.wall) done({ status: code || 200, url: r.url, text: r.text });
          else if (Date.now() > end) done({ status: 403, url: r.url, text: r.text }); }, () => {});
    }, 700);
  });
  const p = nav.chain.then(run, run); nav.chain = p.catch(() => {});
  clearTimeout(nav.close); nav.close = setTimeout(() => { if (nav.w && !nav.w.isDestroyed()) nav.w.destroy(); nav.w = null; }, 120000);
  return p;
}
ipcMain.handle("site-get", async (e, url) => {
  if (!fromVesper(e) || typeof url !== "string" || !/^https:\/\//.test(url) || !PASS_HOSTS.test(hostOf(url))) return { status: 0, url, text: null };
  const r = await readerGet(url);
  return walled(r) ? navGet(url) : r;
});
// episode lists: JustWatch answers websites with "no"; the app asks it directly
ipcMain.handle("jw", async (e, body) => {
  if (!fromVesper(e) || typeof body !== "string" || body.length > 20000) return null;
  try { const r = await net.fetch("https://apis.justwatch.com/graphql", { method: "POST", headers: { "content-type": "application/json" }, body });
    return { status: r.status, url: "https://apis.justwatch.com/graphql", text: await r.text() }; } catch (x) { return { status: 0, text: null }; }
});
ipcMain.handle("site-check", (e, url, name) => {
  if (!fromVesper(e) || typeof url !== "string" || !/^https:\/\//.test(url) || !PASS_HOSTS.test(hostOf(url))) return false;
  return siteCheck(url, name);
});

// ---------- FebBox: Vesper's own player uses your FebBox sign-in in this app ----------
const FB = "https://www.febbox.com";
const FB_OK = /^\/console\/(user_info|file_list_ajax|file_more_info|video_quality_list|player|file_share_query|file_share_save)(\?|$)/;
const SUBFILE = /^https:\/\/[^\/]+\/[^?#]+\.(srt|vtt|ass|ssa)(\?|$)/i;   // FebBox's subtitle files (they live on other addresses)
async function fb(p, method, body) {
  if (typeof p === "string" && SUBFILE.test(p)) { try { const r = await net.fetch(p); return { status: r.status, text: await r.text() }; } catch (e) { return { status: 0, text: null }; } }
  if (typeof p !== "string" || !FB_OK.test(p)) return null;
  try {
    const post = method === "POST";
    const r = await session.defaultSession.fetch(FB + p, { method: post ? "POST" : "GET", credentials: "include",
      headers: post ? { "X-Requested-With": "XMLHttpRequest", "Content-Type": "application/x-www-form-urlencoded" } : { "X-Requested-With": "XMLHttpRequest" },
      body: post ? String(body || "") : undefined });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { status: 0, text: null }; }
}
async function fbUser() { const r = await fb("/console/user_info"); try { const j = JSON.parse(r.text); return j && j.code === 1 && j.user ? j.user : null; } catch (e) { return null; } }
const FF_UA = "Mozilla/5.0 (" + (process.platform === "darwin" ? "Macintosh; Intel Mac OS X 10.15" : "Windows NT 10.0; Win64; x64") + "; rv:140.0) Gecko/20100101 Firefox/140.0";
let signing = null;
async function fbSignIn() {
  if (await fbUser()) return true;
  if (signing) return signing;
  signing = new Promise((resolve) => {
    const w = new BrowserWindow({ parent: win || undefined, width: 520, height: 720, title: "Sign in to FebBox", autoHideMenuBar: true, backgroundColor: "#ffffff",
      webPreferences: { sandbox: true, contextIsolation: true } });
    // "Sign in with Google": Google turns away sign-ins inside apps that look like an embedded Chrome, so the FebBox
    // sign-in window and its Google pop-up present themselves as Firefox (FebBox doesn't mind)
    w.webContents.setUserAgent(FF_UA);
    w.webContents.setWindowOpenHandler(({ url }) => /^https:\/\//.test(url) ? { action: "allow", createWindow: (o) => {
      const c = new BrowserWindow({ ...o, parent: w, width: 500, height: 680, autoHideMenuBar: true, backgroundColor: "#ffffff", webPreferences: { ...(o.webPreferences || {}), sandbox: true, contextIsolation: true } });
      c.webContents.setUserAgent(FF_UA); return c.webContents; } } : { action: "deny" });
    let done = false;
    const finish = (ok) => { if (done) return; done = true; clearInterval(t); if (!w.isDestroyed()) w.destroy(); signing = null; resolve(ok); };
    const t = setInterval(async () => { if (await fbUser()) finish(true); }, 2000);
    w.on("closed", async () => finish(!!(await fbUser())));
    w.loadURL(FB + "/login").catch(() => {});
  });
  return signing;
}
ipcMain.handle("fb", (e, p, method, body) => fromVesper(e) ? fb(p, method, body) : null);
ipcMain.handle("fb-signin", (e) => fromVesper(e) ? fbSignIn() : false);

// ---------- subtitles: your SubDL / OpenSubtitles / Wyzie keys are kept in this app, never on the website ----------
const KEYS = () => path.join(app.getPath("userData"), "subtitle-keys.json");
function keys() { try { return JSON.parse(fs.readFileSync(KEYS(), "utf8")) || {}; } catch (e) { return {}; } }
ipcMain.handle("subs", async (e, a) => {
  if (!fromVesper(e) || !a || typeof a !== "object") return null;
  try {
    if (a.act === "status") return VSS.has(keys());
    if (a.act === "setKeys") {
      const k = a.keys || {}, cur = keys(), out = {};
      ["osKey", "osUser", "osPass", "subdlKey", "wyzieKey"].forEach((n) => { const v = k[n] == null ? cur[n] : String(k[n]).trim().slice(0, 200); if (v) out[n] = v; });
      fs.writeFileSync(KEYS(), JSON.stringify(out)); return VSS.has(out);
    }
    if (a.act === "search") return await VSS.search(keys(), a.q || {});
    if (a.act === "download") return { b64: VSS.b64(await VSS.download(keys(), a.item)) };
  } catch (x) { return { error: String((x && x.message) || x) }; }
  return null;
});

// ---------- free servers feel built in: the helper's frame scripts go into Vesper's player frames ----------
// (the newest copy comes from the website, so it improves without reinstalling; the copy in the app is the fallback)
let FRAME_JS = "";
function frameJs() {
  const local = ["frame.js", "frame-main.js"].map((f) => { try { return fs.readFileSync(path.join(__dirname, f), "utf8"); } catch (e) { return ""; } }).join("\n");
  FRAME_JS = local;
  Promise.all(["frame.js", "frame-main.js"].map((f) => net.fetch(SITE + "extension/" + f).then((r) => r.ok ? r.text() : Promise.reject()))).then((t) => { FRAME_JS = t.join("\n"); }, () => {});
}
function injectFrames(wc) {
  wc.on("did-frame-finish-load", (ev, isMain, pid, rid) => {
    if (isMain || !FRAME_JS) return;
    let f = null; try { f = webFrameMain.fromId(pid, rid); } catch (e) {}
    if (f && !f.isDestroyed?.()) f.executeJavaScript(FRAME_JS).catch(() => {});
  });
}

// ---------- safety: nothing downloads by itself ----------
// Only Vesper's own files (a backup you save, made inside Vesper's page) may download; anything a player, an ad or
// another site tries to download is cancelled.
function guardDownloads() {
  session.defaultSession.on("will-download", (ev, item) => {
    const u = item.getURL() || "", site = new URL(SITE).origin;
    if (u.startsWith(SITE) || u.startsWith("blob:" + site)) return;
    ev.preventDefault();
  });
}

// ---------- the main window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, backgroundColor: "#0a0a10", title: "Vesper", autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true }
  });
  win.loadURL(SITE);
  // FebBox, players and other pages Vesper opens stay inside the app, in their own window
  // (only Vesper itself may open windows: a player frame's pop-up ads are refused)
  win.webContents.setWindowOpenHandler(({ url, referrer }) => {
    const from = (referrer && referrer.url) || "";
    if (from && !from.startsWith(SITE)) return { action: "deny" };
    if (/^https?:|^about:blank/.test(url)) return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#0a0a10", width: 1280, height: 800 } };
    return { action: "deny" };
  });
  // the main window always shows Vesper; any other address Vesper sends it to opens in your normal browser
  // (a player frame trying to take over the window is simply stopped)
  win.webContents.on("will-navigate", (ev, url) => {
    if (url.startsWith(SITE)) return;
    ev.preventDefault();
    const by = ev.initiator; if (by && by !== win.webContents.mainFrame) return;
    shell.openExternal(url);
  });
  injectFrames(win.webContents);
  win.on("closed", () => { win = null; });
}

Menu.setApplicationMenu(process.platform === "darwin" ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }, { role: "viewMenu" }, { role: "windowMenu" }]) : null);
// streaming services see a normal Chrome (they turn away unknown browsers)
app.userAgentFallback = app.userAgentFallback.replace(/ (Electron|vesper-desktop|Vesper)\/\S+/gi, "");
app.whenReady().then(async () => {
  if (components && components.whenReady) { try { await components.whenReady(); } catch (e) { console.log("Widevine:", e && e.message); } }
  frameJs();
  guardDownloads();
  createWindow();
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
