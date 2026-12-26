/* Vesper helper — inside Vesper's free-server frames only: the page itself can't open pop-ups or new tabs
   (the usual way these players show ads). Runs in the frame's own world so the page's window.open is replaced. */
(function () {
  try { if (window === window.top) return; } catch (e) { return; }
  var ao = location.ancestorOrigins, top = ao && ao.length ? ao[ao.length - 1] : "";
  if (!/^https:\/\/ayushman09122004\.github\.io$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(top)) return;
  try { Object.defineProperty(window, "open", { configurable: false, writable: false, value: function () { return null; } }); } catch (e) { window.open = function () { return null; }; }
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest("a[href]");
    if (a && ((a.target && a.target !== "_self") || /^https?:/.test(a.getAttribute("href") || "") && a.host !== location.host)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
})();
