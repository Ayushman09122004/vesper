/* Vesper for iPhone — keeps the app working offline and opening instantly. The show list refreshes whenever you're online. */
var V = "vesper-v67";
var DATA = "vesper-data";   // the saved catalog/trailers (written by m.js) — kept across versions
var SHELL = ["./", "index.html", "m.css", "m.js", "sitereader.js", "seek.js", "sites.js", "nfworld.js", "subfind.js", "free.js", "vsubs.js", "vplayer.js", "extras.js", "desk.js", "deskfx.js", "explore.js", "vexp.js", "sync.js", "shim.js", "shape.js", "taste.js", "config.js", "manifest.webmanifest",
  "fonts/inter-latin.woff2", "icons/vp-icon-180.png", "icons/vesper-mark.svg", "logos/netflix.png", "logos/amazon.png", "logos/hotstar.png", "logos/apple.png", "logos/crunchyroll.png"];
self.addEventListener("install", function (e) { e.waitUntil(caches.open(V).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== V && k !== DATA; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
function save(req, r) { if (r && r.ok) { var cp = r.clone(); caches.open(V).then(function (c) { c.put(req, cp); }); } return r; }
self.addEventListener("fetch", function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  // posters: the phone's own image cache keeps them for a year (WebP, tiny), so the worker leaves them alone
  if (u.hostname === "images.justwatch.com") return;
  if (u.origin !== location.origin) return;
  // daily data (catalog, trailers…): the browser checks it with a tiny "not modified" reply; m.js keeps its own saved copy
  if (/\.json$/.test(u.pathname)) return;
  // files with ?v= never change for that version: the saved copy opens at once, no network wait
  if (u.searchParams.has("v")) {
    e.respondWith(caches.match(e.request).then(function (hit) { return hit || fetch(e.request).then(function (r) { return save(e.request, r); }); })
      .catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
    return;
  }
  // the page itself and the rest: fresh from the network when possible (so new versions arrive), the saved copy when offline
  e.respondWith(fetch(e.request, { cache: "no-store" }).then(function (r) { return save(e.request, r); })
    .catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});
