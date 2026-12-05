/* What the web app may ask of the laptop app: ShowBox pages read with your pass and ShowBox's check, FebBox with
   your sign-in (for Vesper's own player), subtitle search with the keys kept in the app. */
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("VesperDesktop", {
  version: "1.1.0",
  caps: ["fb", "subs", "frames"],
  siteGet: (url) => ipcRenderer.invoke("site-get", url),
  siteCheck: (url, name) => ipcRenderer.invoke("site-check", url, name),
  jw: (body) => ipcRenderer.invoke("jw", body),
  fb: (p, method, body) => ipcRenderer.invoke("fb", p, method || "GET", body || ""),
  fbSignIn: () => ipcRenderer.invoke("fb-signin"),
  subs: (a) => ipcRenderer.invoke("subs", a)
});
