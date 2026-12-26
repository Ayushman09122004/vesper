/* Vesper helper — free servers feel built in (same idea as the Fire TV app's vtv-inject.js).
   Runs in every frame, but does nothing unless the frame sits inside Vesper's own page (its top is Vesper).
   It never touches the video's address or data: it only
     - does what Vesper's controls ask (play / pause / seek / volume) to the player's own <video>,
     - tells Vesper what the video is doing (time, length, paused, buffering),
     - on request shows only the picture (the player's own buttons, banners and overlays hidden),
     - starts the player (presses its big ▶),
   so Vesper's controls, resume and subtitles work on every server. Pop-up ads can't fire: Vesper's controls sit over
   the frame (no clicks reach the player) and, in frame-main.js, the frame's window.open does nothing.
   Messages: down {__vtv:{c,t}} · up {type:"PLAYER_EVENT",data:{event,currentTime,duration},vtv:{…}}
   The laptop app (desktop/) injects this same file. */
(function () {
  if (window.__vesperFrame) return; window.__vesperFrame = 1;
  try { if (window === window.top) return; } catch (e) { return; }
  var ao = location.ancestorOrigins, top = ao && ao.length ? ao[ao.length - 1] : "";
  if (!/^https:\/\/ayushman09122004\.github\.io$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(top)) return;

  var PIC = false, lastSent = "", started = 0, startT = null;
  var PLAYSEL = ".jw-display-icon-display,.jw-icon-display,.vjs-big-play-button,.plyr__control--overlaid,.art-control-play,.art-state-play," +
    "media-play-button,[data-media-play-button],.clappr-big-play,.fluid_initial_play,.play-button,.btn-play,.playbtn,#play,#playButton,[aria-label='Play'],[aria-label='play'],[title='Play']";

  function vids() { return [].slice.call(document.getElementsByTagName("video")); }
  function main() {   // the player's video: the biggest one that has something loaded
    var best = null, ba = -1;
    vids().forEach(function (v) { var a = (v.clientWidth || 1) * (v.clientHeight || 1) * (v.readyState > 0 || v.currentSrc ? 4 : 1); if (a > ba) { ba = a; best = v; } });
    return best;
  }
  function kids(msg) { [].forEach.call(document.getElementsByTagName("iframe"), function (f) { try { f.contentWindow.postMessage(msg, "*"); } catch (e) {} }); }
  // up: the frame right under Vesper speaks to Vesper itself; deeper frames pass it up through their parents
  function up(m) {
    try { if (window.parent === window.top) window.top.postMessage(m, "*"); else window.parent.postMessage({ __vtvUp: m }, "*"); } catch (e) {}
  }

  // ---- picture only (a style that's present only while it's on: players rewrite their page's classes) ----
  var css = null, picEl = null;
  function style(on) {
    if (!on) { if (css) css.remove(); css = null; return; }
    if (!css) { css = document.createElement("style");
      css.textContent =
        "html,body{background:#000!important;overflow:hidden!important}" +
        "body *{visibility:hidden!important;pointer-events:none!important}" +
        ".vesper-pic-on{visibility:visible!important;position:fixed!important;left:0!important;top:0!important;right:auto!important;bottom:auto!important;" +
        "width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;z-index:2147483647!important;" +
        "object-fit:contain!important;background:#000!important;transform:none!important;margin:0!important;padding:0!important;border:0!important;opacity:1!important;filter:none!important;clip-path:none!important}" +
        "video.vesper-pic-on::-webkit-media-controls,video.vesper-pic-on::-webkit-media-controls-enclosure{display:none!important}"; }
    if (!css.isConnected) (document.head || document.documentElement).appendChild(css);
  }
  function pic(on, el) {
    PIC = !!on;
    if (picEl && picEl !== el) picEl.classList.remove("vesper-pic-on");
    picEl = on ? el : null;
    if (picEl) picEl.classList.add("vesper-pic-on");
    style(!!picEl);
  }
  function picHere() { if (!PIC) return; var v = main(); if (v && (v.readyState > 0 || v.currentSrc)) pic(true, v); else if (picEl) { picEl.classList.add("vesper-pic-on"); style(true); } }

  // ---- reports ----
  function state(v, ev) {
    var b = 0; try { if (v.buffered.length) b = v.buffered.end(v.buffered.length - 1); } catch (e) {}
    return { type: "PLAYER_EVENT", data: { event: ev, currentTime: v.currentTime || 0, duration: isFinite(v.duration) ? v.duration : 0 },
      vtv: { paused: v.paused, muted: v.muted, vol: v.volume, waiting: v.readyState < 3 && !v.paused, buf: b, w: v.videoWidth || 0, h: v.videoHeight || 0, live: v.duration === Infinity } };
  }
  function hook(v) {
    if (v.__vesper) return; v.__vesper = 1;
    ["play", "playing", "pause", "ended", "seeking", "waiting", "loadedmetadata", "volumechange"].forEach(function (ev) {
      v.addEventListener(ev, function () { if (v !== main()) return; if (ev === "loadedmetadata" || ev === "playing") picHere(); up(state(v, ev === "loadedmetadata" || ev === "volumechange" ? "timeupdate" : ev)); });
    });
  }
  setInterval(function () {
    var v = main(); if (!v) return; hook(v);
    var s = state(v, "timeupdate"), k = [Math.round(s.data.currentTime * 2), s.vtv.paused, s.vtv.muted, Math.round(s.data.duration)].join();
    if (k !== lastSent || !v.paused) { lastSent = k; up(s); }
  }, 500);

  // ---- starting: press the player's big ▶, then play ----
  function pressPlay() {
    var b = null; try { b = document.querySelector(PLAYSEL); } catch (e) {}
    if (!b) { b = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2); if (b && (b.tagName === "IFRAME" || b === document.body || b === document.documentElement)) b = null; }
    if (b) { try { b.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); b.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); b.click(); } catch (e) {} return true; }
    return false;
  }
  function start() {
    started = Date.now(); clearInterval(startT);
    startT = setInterval(function () {
      var v = main();
      if (v && !v.paused && v.readyState > 2) { clearInterval(startT); return; }
      if (Date.now() - started > 20000) { clearInterval(startT); return; }
      if (v && (v.readyState > 0 || v.currentSrc)) {
        var p = v.play(); if (p && p.catch) p.catch(function () { v.muted = true; var p2 = v.play(); if (p2 && p2.catch) p2.catch(function () {}); });
      } else pressPlay();
    }, 1200);
  }

  // ---- what Vesper asks ----
  window.addEventListener("message", function (e) {
    var d = e.data; if (!d || typeof d !== "object") return;
    if (d.__vtvUp) {   // from a frame inside this one: mark that frame as the picture's, pass it up
      var m = d.__vtvUp;
      if (m && m.data && (m.data.duration > 0 || m.vtv && m.vtv.w)) [].forEach.call(document.getElementsByTagName("iframe"), function (f) { if (f.contentWindow === e.source && PIC && picEl !== f) pic(true, f); });
      up(m); return;
    }
    var c = d.__vtv; if (!c || typeof c !== "object") return;
    kids(d);
    var v = main();
    if (c.c === "pic") { PIC = !!c.t; if (!PIC) pic(false); else picHere(); return; }
    if (c.c === "start") return start();
    if (!v) return;
    try {
      if (c.c === "play") { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      else if (c.c === "pause") v.pause();
      else if (c.c === "toggle") { if (v.paused) { var p3 = v.play(); if (p3 && p3.catch) p3.catch(function () {}); } else v.pause(); }
      else if (c.c === "seek" && isFinite(+c.t)) v.currentTime = Math.max(0, Math.min(+c.t, (v.duration || 1e9) - 1));
      else if (c.c === "skip" && isFinite(+c.t)) v.currentTime = Math.max(0, Math.min(v.currentTime + +c.t, (v.duration || 1e9) - 1));
      else if (c.c === "vol" && isFinite(+c.t)) { v.volume = Math.max(0, Math.min(1, +c.t)); if (v.volume > 0) v.muted = false; }
      else if (c.c === "mute") v.muted = !!c.t;
    } catch (err) {}
    up(state(v, "timeupdate"));
  });
})();
