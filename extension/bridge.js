/* On Vesper's page: tells Vesper the helper is here, and carries its ShowBox requests to the helper (bg.js). */
document.documentElement.setAttribute("data-vesper-ext", "2");
window.addEventListener("message", function (e) {
  if (e.source !== window || !e.data || e.data.vesperExt !== 1) return;
  var m = e.data;
  try {
    chrome.runtime.sendMessage({ op: m.op, url: m.url, name: m.name, body: typeof m.body === "string" ? m.body : "" }, function (r) {
      if (chrome.runtime.lastError) r = null;
      window.postMessage({ vesperExtReply: m.id, result: r }, location.origin);
    });
  } catch (err) { window.postMessage({ vesperExtReply: m.id, result: null }, location.origin); }
});
