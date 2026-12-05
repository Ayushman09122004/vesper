/* What the web app may ask of the laptop app: ShowBox pages read with your pass, and ShowBox's check. */
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("VesperDesktop", {
  version: "1.0.1",
  siteGet: (url) => ipcRenderer.invoke("site-get", url),
  siteCheck: (url, name) => ipcRenderer.invoke("site-check", url, name),
  jw: (body) => ipcRenderer.invoke("jw", body)
});
