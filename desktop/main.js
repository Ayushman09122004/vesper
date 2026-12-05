/* Vesper for laptops (Windows / Mac / Linux).
   It shows the live web app (so every website update appears here by itself) and adds the one thing a website
   can't do: ShowBox. ShowBox asks every visitor to prove they're human, and keeps the pass it gives only for its
   own pages. So, like the Fire TV app:
     - you pass ShowBox's check once, in a window inside Vesper (it closes by itself when you're through);
     - Vesper then reads ShowBox through an invisible ShowBox page that uses your pass, exactly like you browsing it.
   The pass is saved in this app on this laptop (ShowBox ties it to the device), so each laptop asks once. */
const { app, BrowserWindow, ipcMain, shell, Menu, net } = require("electron");
const path = require("path");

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

ipcMain.handle("site-get", (e, url) => {
  if (!fromVesper(e) || typeof url !== "string" || !/^https:\/\//.test(url) || !PASS_HOSTS.test(hostOf(url))) return { status: 0, url, text: null };
  return readerGet(url);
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

// ---------- the main window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, backgroundColor: "#0a0a10", title: "Vesper", autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true }
  });
  win.loadURL(SITE);
  // FebBox, players and other pages Vesper opens stay inside the app, in their own window
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:|^about:blank/.test(url)) return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#0a0a10", width: 1280, height: 800 } };
    return { action: "deny" };
  });
  // the main window always shows Vesper; any other address it's sent to opens in your normal browser
  win.webContents.on("will-navigate", (ev, url) => { if (!url.startsWith(SITE)) { ev.preventDefault(); shell.openExternal(url); } });
  win.on("closed", () => { win = null; });
}

Menu.setApplicationMenu(process.platform === "darwin" ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }, { role: "viewMenu" }, { role: "windowMenu" }]) : null);
app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
