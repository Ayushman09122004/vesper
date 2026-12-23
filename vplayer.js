/* Vesper's own player (laptop app, and Chrome / Edge with the Vesper helper). window.VP
   - FebBox plays here instead of on FebBox's site: the share ShowBox gives is saved into YOUR FebBox (your sign-in,
     through the helper / app), the film or episode is found in it, and FebBox's playable links play in a <video>
     with quality choice, resume, episodes and "next episode" — the Fire TV app's FebBox player, for computers.
   - subtitles: FebBox's own, or found online and synced to this exact video (vsubs.js, from PerfectSubs), or your
     own file; G / H nudge the timing.
   - its controls (VP.bar) also sit over the free servers' players (free.js) when the helper is there.
   Plain browsers (iPhone…) never get here: everything checks for the helper / app first. */
(function () {
  var LS = window.localStorage, FB = "https://www.febbox.com";
  var VEXT = /\.(mkv|mp4|m4v|avi|mov|ts|m2ts|webm|wmv|mpg|mpeg)$/i;
  function ld(k, d) { try { var v = JSON.parse(LS.getItem("vesper.vp." + k)); return v == null ? d : v; } catch (e) { return d; } }
  function sv(k, v) { try { LS.setItem("vesper.vp." + k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pass() { return window.VesperPass || null; }
  function can(cap) { var p = pass(); return !!(p && (p.caps || []).indexOf(cap) >= 0); }
  function clock(s) { s = Math.max(0, Math.floor(s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (x < 10 ? "0" : "") + x; }
  function left(t, d) { var m = Math.round(Math.max(0, d - t) / 60); return m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m left" : m + " min left"; }
  function I(p, fill) { return '<svg viewBox="0 0 24 24" ' + (fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"') + ">" + p + "</svg>"; }
  var IC = {
    play: I('<path d="M7 4.5v15l12.5-7.5z"/>', 1), pause: I('<path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/>', 1),
    back: I('<path d="M11 5l-7 7 7 7M4.5 12H20"/>'), close: I('<path d="M6 6l12 12M18 6L6 18"/>'),
    rw: I('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/><text x="12" y="15.3" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-family="system-ui" font-weight="700">10</text>'),
    ff: I('<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4.5h-4.5"/><text x="12" y="15.3" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-family="system-ui" font-weight="700">10</text>'),
    vol: I('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'), mute: I('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
    cc: I('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M10.2 10.4a2.2 2.2 0 1 0 0 3.2M16.6 10.4a2.2 2.2 0 1 0 0 3.2"/>'),
    hq: I('<path d="M4 7h10M4 12h6M4 17h10"/><circle cx="17" cy="7" r="2"/><circle cx="13" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>'),
    eps: I('<rect x="3.5" y="4.5" width="17" height="4" rx="1.2"/><rect x="3.5" y="10" width="17" height="4" rx="1.2"/><rect x="3.5" y="15.5" width="17" height="4" rx="1.2"/>'),
    next: I('<path d="M5 5.5v13l9-6.5z"/><path d="M18.5 5.5v13"/>'), full: I('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    unfull: I('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'), hand: I('<path d="M8.5 11V5.5a1.5 1.5 0 0 1 3 0V10M11.5 10V4.5a1.5 1.5 0 0 1 3 0V10M14.5 10V6a1.5 1.5 0 0 1 3 0v7.5a6 6 0 0 1-6 6h-.6a6 6 0 0 1-4.6-2.2L3.5 14a1.6 1.6 0 0 1 2.3-2.2L8.5 14"/>')
  };

  // ---------------------------------------------------------------- styles
  var css = document.createElement("style");
  css.textContent =
    ".vpp{position:fixed;inset:0;z-index:320;background:#000;color:#fff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .22s;user-select:none;-webkit-user-select:none;overflow:hidden}" +
    ".vpp.on{opacity:1;pointer-events:auto}.vpp.hidecur{cursor:none}" +
    ".vpv{position:absolute;inset:0;width:100%;height:100%;background:#000;object-fit:contain}" +
    ".vpart{position:absolute;inset:0;background:#000 center/cover no-repeat;opacity:0;transition:opacity .5s}.vpp.load.start .vpart{opacity:.35}" +
    ".vphit{position:absolute;inset:0}" +
    ".vpmid{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;max-width:min(520px,86vw);pointer-events:none}" +
    ".vpspin{width:46px;height:46px;border-radius:50%;border:3px solid rgba(255,255,255,.18);border-top-color:#fff;animation:vpsp 0.9s linear infinite;opacity:0;transition:opacity .2s}" +
    ".vpp.load .vpspin{opacity:1}@keyframes vpsp{to{transform:rotate(360deg)}}" +
    ".vpmsg{font-size:15px;line-height:1.45;color:rgba(255,255,255,.82);text-shadow:0 1px 3px rgba(0,0,0,.8)}.vpmsg b{display:block;font-size:20px;color:#fff;margin-bottom:6px}" +
    ".vpact{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;pointer-events:auto}" +
    ".vpbtn{height:44px;padding:0 20px;border-radius:8px;border:0;background:#fff;color:#000;font:600 15px inherit;font-family:inherit;cursor:pointer}.vpbtn.g{background:rgba(255,255,255,.16);color:#fff}" +
    ".vpbtn:hover{filter:brightness(.92)}" +
    ".vptop{position:absolute;left:0;right:0;top:0;padding:18px 22px 50px;display:flex;align-items:center;gap:14px;background:linear-gradient(rgba(0,0,0,.72),transparent);transition:opacity .25s}" +
    ".vpt{min-width:0}.vpt b{display:block;font-size:19px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.vpt span{display:block;font-size:13.5px;color:rgba(255,255,255,.7);margin-top:2px}" +
    ".vpico{width:42px;height:42px;flex:none;border-radius:50%;border:0;background:transparent;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;position:relative}" +
    ".vpico svg{width:24px;height:24px}.vpico:hover{background:rgba(255,255,255,.14)}.vpico.on:after{content:'';position:absolute;bottom:5px;left:50%;width:14px;height:2px;margin-left:-7px;border-radius:2px;background:#e50914}" +
    ".vpbot{position:absolute;left:0;right:0;bottom:0;padding:60px 18px 14px;background:linear-gradient(transparent,rgba(0,0,0,.78));transition:opacity .25s}" +
    ".vpp.calm .vptop,.vpp.calm .vpbot,.vpbar.calm .vpbot{opacity:0;pointer-events:none}" +
    ".vpseek{position:relative;height:22px;display:flex;align-items:center;cursor:pointer;margin:0 6px 4px}" +
    ".vptrack{position:relative;flex:1;height:4px;border-radius:4px;background:rgba(255,255,255,.25);transition:height .12s}.vpseek:hover .vptrack{height:6px}" +
    ".vptrack i{position:absolute;left:0;top:0;bottom:0;border-radius:4px;transform-origin:0 50%;width:100%}" +
    ".vpbuf{background:rgba(255,255,255,.35);transform:scaleX(0)}.vppro{background:#e50914;transform:scaleX(0)}" +
    ".vpknob{position:absolute;top:50%;left:0;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#e50914;transform:scale(0);transition:transform .12s}.vpseek:hover .vpknob{transform:scale(1)}" +
    ".vptip{position:absolute;bottom:24px;left:0;transform:translateX(-50%);background:rgba(20,20,24,.92);padding:4px 8px;border-radius:5px;font-size:12.5px;font-variant-numeric:tabular-nums;opacity:0;pointer-events:none}.vpseek:hover .vptip{opacity:1}" +
    ".vprow{display:flex;align-items:center;gap:4px}.vpgrow{flex:1}" +
    ".vptime{font-size:14px;font-variant-numeric:tabular-nums;color:rgba(255,255,255,.88);margin-left:8px;white-space:nowrap}" +
    ".vpvol{display:flex;align-items:center}.vpvol input{width:0;opacity:0;transition:width .18s,opacity .18s;accent-color:#fff}.vpvol:hover input,.vpvol input:focus{width:84px;opacity:1}" +
    ".vpqual{font-size:12px;font-weight:700;letter-spacing:.02em;color:rgba(255,255,255,.75);margin:0 4px;white-space:nowrap}" +
    ".vpsub{position:absolute;left:5%;right:5%;bottom:9%;text-align:center;pointer-events:none;transition:bottom .25s;z-index:1}" +
    ".vpp:not(.calm) .vpsub,.vpbar:not(.calm) .vpsub{bottom:max(9%,118px)}.vpsub.top{bottom:auto;top:8%}" +
    ".vpsub span{display:inline;font-size:clamp(17px,2.55vw,40px);line-height:1.32;font-weight:600;color:#fff;background:rgba(0,0,0,.55);padding:.06em .35em;-webkit-box-decoration-break:clone;box-decoration-break:clone;" +
    "text-shadow:0 1px 2px rgba(0,0,0,.9)}.vpp[data-sz=s] .vpsub span{font-size:clamp(14px,2vw,30px)}.vpp[data-sz=l] .vpsub span{font-size:clamp(20px,3.2vw,52px)}" +
    ".vpnote{position:absolute;top:84px;left:50%;transform:translateX(-50%);background:rgba(18,18,22,.9);border-radius:8px;padding:9px 14px;font-size:14px;display:flex;gap:12px;align-items:center;opacity:0;pointer-events:none;transition:opacity .2s;white-space:nowrap}" +
    ".vpnote.on{opacity:1;pointer-events:auto}.vpnote button{background:none;border:0;color:#fff;font:700 14px inherit;font-family:inherit;text-decoration:underline;cursor:pointer;padding:0}" +
    ".vppanel{position:absolute;top:0;right:0;bottom:0;width:min(400px,92vw);background:rgba(16,16,20,.97);transform:translateX(100%);transition:transform .25s;display:flex;flex-direction:column;z-index:3}" +
    ".vpp.panel .vppanel,.vpbar.panel .vppanel{transform:none}" +
    ".vpph{display:flex;align-items:center;padding:18px 14px 10px 20px;gap:8px}.vpph b{flex:1;font-size:18px}" +
    ".vppb{flex:1;overflow-y:auto;padding:0 12px 24px}" +
    ".vpo{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:none;border:0;color:#fff;padding:11px 10px;border-radius:8px;cursor:pointer;font:15px inherit;font-family:inherit}" +
    ".vpo:hover{background:rgba(255,255,255,.08)}.vpo.on{background:rgba(255,255,255,.13)}.vpo small{display:block;color:rgba(255,255,255,.55);font-size:12.5px;margin-top:2px}" +
    ".vpo .vpck{width:18px;flex:none;color:#e50914;font-weight:800}.vpo div{min-width:0;flex:1}.vpo b{font-weight:600}" +
    ".vpo .vpep{flex:none;width:28px;color:rgba(255,255,255,.55);font-variant-numeric:tabular-nums}" +
    ".vpo .vpeb{display:block;height:3px;border-radius:2px;background:rgba(255,255,255,.2);margin-top:6px;overflow:hidden}.vpo .vpeb i{display:block;height:100%;background:#e50914}" +
    ".vph{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.5);margin:16px 10px 6px}" +
    ".vpnote2{font-size:13px;line-height:1.45;color:rgba(255,255,255,.6);margin:6px 10px 10px}.vpnote2.err{color:#ff8a80}" +
    ".vprowb{display:flex;gap:8px;margin:6px 10px;flex-wrap:wrap}.vprowb button,.vprowb label{flex:1;min-width:0;height:38px;border-radius:8px;border:0;background:rgba(255,255,255,.1);color:#fff;font:600 13.5px inherit;font-family:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;white-space:nowrap;padding:0 10px}" +
    ".vprowb button:hover,.vprowb label:hover{background:rgba(255,255,255,.17)}.vprowb button.pri{background:#fff;color:#000}" +
    ".vpsync{display:flex;align-items:center;gap:8px;margin:6px 10px}.vpsync span{flex:1;text-align:center;font-variant-numeric:tabular-nums;font-size:14px}.vpsync button{width:64px;height:36px;border-radius:8px;border:0;background:rgba(255,255,255,.1);color:#fff;cursor:pointer;font:600 13px inherit;font-family:inherit}" +
    ".vpsel{width:calc(100% - 20px);margin:4px 10px;height:38px;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;border:0;padding:0 10px;font:600 14px inherit;font-family:inherit}" +
    ".vpin{width:calc(100% - 20px);margin:4px 10px;height:38px;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.12);padding:0 10px;font:14px inherit;font-family:inherit;box-sizing:border-box}" +
    ".vpnext{position:absolute;right:28px;bottom:120px;background:rgba(18,18,22,.94);border-radius:10px;padding:16px 18px;width:300px;display:none}.vpp.next .vpnext{display:block}" +
    ".vpnext small{color:rgba(255,255,255,.6);font-size:12px;text-transform:uppercase;letter-spacing:.08em;font-weight:700}.vpnext b{display:block;font-size:16px;margin:4px 0 12px}" +
    ".vpnext .vpact{justify-content:flex-start}" +
    // the controls over a free server's frame
    ".vpbar{position:absolute;inset:0;z-index:2}.vpbar.pass{pointer-events:none}.vpbar.pass .vpbot,.vpbar.pass .vpnote,.vpbar.pass .vppanel{pointer-events:auto}" +
    ".vpbar .vpbot{padding:40px 12px 8px}.vpbar .vpico{width:38px;height:38px}.vpbar .vpico svg{width:22px;height:22px}" +
    "@media (max-width:640px){.vptime{font-size:12.5px}.vpqual{display:none}.vpico{width:38px;height:38px}}";
  document.head.appendChild(css);

  // ---------------------------------------------------------------- the control bar (also over free servers)
  // api: { state() → {t,d,paused,buf,muted,vol,waiting}, toggle(), seek(t), skip(d), vol(v), mute(b), full(), isFull(),
  //        extras: [{k, icon, title, fn}] (right side), quality() → label }
  function bar(host, api) {
    var root = document.createElement("div"); root.className = "vpbot";
    root.innerHTML = '<div class="vpseek"><div class="vptrack"><i class="vpbuf"></i><i class="vppro"></i><span class="vpknob"></span></div><div class="vptip"></div></div>' +
      '<div class="vprow"><button class="vpico" data-k="play" title="Play (space)">' + IC.play + '</button><button class="vpico" data-k="rw" title="Back 10 s (←)">' + IC.rw + "</button>" +
      '<button class="vpico" data-k="ff" title="Forward 10 s (→)">' + IC.ff + '</button><div class="vpvol"><button class="vpico" data-k="mute" title="Mute (m)">' + IC.vol + "</button>" +
      '<input type="range" min="0" max="1" step="0.02" value="1" aria-label="Volume"></div><span class="vptime"></span><span class="vpgrow"></span><span class="vpqual"></span>' +
      (api.extras || []).map(function (x) { return '<button class="vpico" data-k="' + x.k + '" title="' + esc(x.title) + '">' + x.icon + "</button>"; }).join("") +
      '<button class="vpico" data-k="full" title="Full screen (f)">' + IC.full + "</button></div>";
    host.appendChild(root);
    var seek = root.querySelector(".vpseek"), pro = root.querySelector(".vppro"), buf = root.querySelector(".vpbuf"), knob = root.querySelector(".vpknob"), tip = root.querySelector(".vptip"),
      time = root.querySelector(".vptime"), range = root.querySelector("input"), qual = root.querySelector(".vpqual"), drag = null;
    function frac(e) { var r = seek.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); }
    seek.addEventListener("pointerdown", function (e) { var s = api.state(); if (!s.d) return; drag = frac(e); seek.setPointerCapture(e.pointerId); paint(); });
    seek.addEventListener("pointermove", function (e) { var s = api.state(), f = frac(e); tip.style.left = (f * 100) + "%"; tip.textContent = clock(f * (s.d || 0)); if (drag != null) { drag = f; paint(); } });
    seek.addEventListener("pointerup", function (e) { if (drag == null) return; var s = api.state(), f = frac(e); drag = null; if (s.d) api.seek(f * s.d); paint(); });
    range.addEventListener("input", function () { api.vol(+range.value); paint(); });
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-k]"); if (!b) return; e.stopPropagation(); var k = b.dataset.k, s = api.state();
      if (k === "play") api.toggle(); else if (k === "rw") api.skip(-10); else if (k === "ff") api.skip(10); else if (k === "mute") api.mute(!s.muted); else if (k === "full") api.full();
      else (api.extras || []).forEach(function (x) { if (x.k === k) x.fn(b); });
      paint();
    });
    function paint() {
      var s = api.state(), d = s.d || 0, t = drag != null ? drag * d : s.t || 0, p = d ? Math.min(1, t / d) : 0;
      pro.style.transform = "scaleX(" + p.toFixed(4) + ")"; knob.style.left = (p * 100) + "%"; buf.style.transform = "scaleX(" + (d ? Math.min(1, (s.buf || 0) / d) : 0).toFixed(4) + ")";
      time.textContent = d ? clock(t) + " / " + clock(d) : s.t ? clock(t) : "";
      root.querySelector('[data-k="play"]').innerHTML = s.paused ? IC.play : IC.pause;
      root.querySelector('[data-k="mute"]').innerHTML = s.muted || s.vol === 0 ? IC.mute : IC.vol;
      if (document.activeElement !== range) range.value = s.muted ? 0 : (s.vol == null ? 1 : s.vol);
      root.querySelector('[data-k="full"]').innerHTML = api.isFull && api.isFull() ? IC.unfull : IC.full;
      qual.textContent = api.quality ? api.quality() || "" : "";
      (api.extras || []).forEach(function (x) { if (x.on) { var b = root.querySelector('[data-k="' + x.k + '"]'); if (b) b.classList.toggle("on", !!x.on()); } });
    }
    return { el: root, paint: paint };
  }
  // shows the controls while the mouse moves, then calms down (only while playing)
  function calmer(el, isPaused, onWake) {
    var t = null;
    function wake(stay) { el.classList.remove("calm", "hidecur"); clearTimeout(t); if (onWake) onWake(); if (stay) return; t = setTimeout(function () { if (!isPaused() && !el.classList.contains("panel")) el.classList.add("calm", "hidecur"); }, 2800); }
    el.addEventListener("mousemove", function () { wake(); }); el.addEventListener("touchstart", function () { wake(); }, { passive: true });
    return wake;
  }

  // ---------------------------------------------------------------- the player
  var P = null, el = null, V = null, B = null, wake = null, hls = null, HlsP = null, posT = 0, backing = false;
  var POS = ld("pos", {}), LAST = ld("last", {}), QPREF = ld("q", "auto"), SUBLANG = ld("sublang", "en"), SUBSZ = ld("subsz", "m"), SUBOWN = ld("subown", {});
  function ui() {
    if (el) return el;
    el = document.createElement("div"); el.className = "vpp"; el.setAttribute("data-sz", SUBSZ);
    el.innerHTML = '<div class="vpart"></div><video class="vpv" playsinline preload="auto"></video><div class="vpsub"></div><div class="vphit"></div>' +
      '<div class="vpmid"><div class="vpspin"></div><div class="vpmsg"></div><div class="vpact"></div></div>' +
      '<div class="vptop"><button class="vpico" data-x title="Back (Esc)">' + IC.back + '</button><div class="vpt"><b></b><span></span></div></div>' +
      '<div class="vpnote"></div><div class="vpnext"><small>Next episode</small><b></b><div class="vpact"><button class="vpbtn" data-nextnow>Play now</button><button class="vpbtn g" data-nextno>Cancel</button></div></div>' +
      '<div class="vppanel"><div class="vpph"><b></b><button class="vpico" data-pclose>' + IC.close + '</button></div><div class="vppb"></div></div>';
    document.body.appendChild(el);
    V = el.querySelector("video");
    B = bar(el, {
      state: function () { var b = 0; try { if (V.buffered.length) b = V.buffered.end(V.buffered.length - 1); } catch (e) {} return { t: V.currentTime, d: isFinite(V.duration) ? V.duration : 0, paused: V.paused, buf: b, muted: V.muted, vol: V.volume }; },
      toggle: toggle, seek: function (t) { V.currentTime = t; }, skip: function (d) { skip(d); }, vol: function (v) { V.volume = v; V.muted = v === 0; sv("vol", v); },
      mute: function (m) { V.muted = m; }, full: full, isFull: function () { return !!document.fullscreenElement; },
      quality: function () { return P && P.opts && P.opts[P.qi] ? qLabel(P.opts[P.qi]) : ""; },
      extras: [{ k: "next", icon: IC.next, title: "Next episode (n)", fn: function () { goNext(); } }, { k: "eps", icon: IC.eps, title: "Episodes", fn: function () { panel("eps"); } },
        { k: "cc", icon: IC.cc, title: "Subtitles (c)", fn: function () { panel("subs"); }, on: function () { return P && P.sub; } }, { k: "hq", icon: IC.hq, title: "Quality", fn: function () { panel("q"); } }]
    });
    V.volume = ld("vol", 1);
    wake = calmer(el, function () { return V.paused; }, function () { B.paint(); });
    el.querySelector(".vphit").addEventListener("click", function () { if (el.classList.contains("panel")) return panelClose(); if (P && P.opts) toggle(); });
    el.querySelector(".vphit").addEventListener("dblclick", full);
    el.addEventListener("click", function (e) {
      if (e.target.closest("[data-x]")) return close();
      if (e.target.closest("[data-pclose]")) return panelClose();
      if (e.target.closest("[data-nextnow]")) return goNext();
      if (e.target.closest("[data-nextno]")) { clearInterval(P && P.nextT); el.classList.remove("next"); return; }
      var a = e.target.closest("[data-act]"); if (a && a.tagName === "A") e.preventDefault(); if (a && P && P.acts && P.acts[a.dataset.act]) P.acts[a.dataset.act](a);
    });
    el.addEventListener("change", function (e) { var a = e.target.closest("[data-chg]"); if (a && P && P.acts && P.acts[a.dataset.chg]) P.acts[a.dataset.chg](a); });
    // video events
    V.addEventListener("loadedmetadata", function () { if (!P) return; if (P.at > 5 && P.at < V.duration - 10) { try { V.currentTime = P.at; } catch (e) {} } P.at = 0; B.paint(); });
    V.addEventListener("playing", function () { if (!P) return; P.wait0 = 0; var first = !P.played; P.played = true; el.classList.remove("load"); if (first) { setTimeout(function () { el.classList.remove("start"); }, 400); msg(""); } wake(); B.paint(); });
    V.addEventListener("waiting", function () { if (P && !P.wait0) P.wait0 = Date.now(); el.classList.add("load"); });
    V.addEventListener("pause", function () { if (!P) return; B.paint(); wake(true); save(true); });
    V.addEventListener("play", function () { if (P) { wake(); B.paint(); } });
    V.addEventListener("timeupdate", function () { if (!P) return; if (!el.classList.contains("calm")) B.paint(); subTick(); var n = Date.now(); if (n - posT > 10000) { posT = n; save(true); } });
    V.addEventListener("volumechange", function () { B.paint(); });
    V.addEventListener("error", function () { if (P && P.opts && V.getAttribute("src")) down("error"); });
    V.addEventListener("ended", function () { if (!P) return; save(true, true); upNext(); });
    setInterval(function () {   // too slow → one quality down, right where you are
      if (!P || !P.opts || !P.wait0 || V.paused) return;
      if (Date.now() - P.wait0 > (P.played ? 12000 : 20000)) down("slow");
    }, 1000);
    document.addEventListener("fullscreenchange", function () { if (B) B.paint(); });
    document.addEventListener("keydown", key, true);
    return el;
  }
  function msg(html, acts) {
    var m = el.querySelector(".vpmsg"), a = el.querySelector(".vpact"); m.innerHTML = html || ""; a.innerHTML = "";
    (acts || []).forEach(function (x, i) { var b = document.createElement("button"); b.className = "vpbtn" + (i ? " g" : ""); b.textContent = x[0]; b.onclick = function (e) { e.stopPropagation(); x[1](); }; a.appendChild(b); });
  }
  function note(html, ms) { var n = el.querySelector(".vpnote"); n.innerHTML = html; n.classList.add("on"); clearTimeout(n._t); n._t = setTimeout(function () { n.classList.remove("on"); }, ms || 2500); }
  function head(title, sub) { el.querySelector(".vpt b").textContent = title || ""; el.querySelector(".vpt span").textContent = sub || ""; }
  function toggle() { if (!P || !P.opts) return; if (V.paused) { var p = V.play(); if (p && p.catch) p.catch(function () {}); } else V.pause(); }
  function skip(d) { if (!V.duration) return; V.currentTime = Math.max(0, Math.min(V.duration - 1, V.currentTime + d)); note((d > 0 ? "+" : "−") + Math.abs(d) + " s", 700); B.paint(); }
  function full() { if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); else el.requestFullscreen().catch(function () {}); }
  function key(e) {
    if (!P || !el.classList.contains("on") || e.metaKey || e.ctrlKey || e.altKey || /input|select|textarea/i.test(e.target.tagName || "")) return;
    var k = e.key, hit = true;
    if (k === " " || k === "k") toggle(); else if (k === "ArrowLeft" || k === "j") skip(-10); else if (k === "ArrowRight" || k === "l") skip(10);
    else if (k === "ArrowUp") { V.volume = Math.min(1, V.volume + 0.05); V.muted = false; note("Volume " + Math.round(V.volume * 100) + "%", 700); }
    else if (k === "ArrowDown") { V.volume = Math.max(0, V.volume - 0.05); note("Volume " + Math.round(V.volume * 100) + "%", 700); }
    else if (k === "f") full(); else if (k === "m") V.muted = !V.muted; else if (k === "n") goNext();
    else if (k === "c") { if (P.sub) { P.subPrev = P.sub; setSub(null, true); note("Subtitles off"); } else if (P.subPrev) { setSub(P.subPrev, true); note("Subtitles on"); } else panel("subs"); }
    else if (k === "g" || k === "h" || k === "G" || k === "H") { if (!P.sub) return; nudge((/g/i.test(k) ? -1 : 1) * (e.shiftKey ? 1 : 0.1)); }
    else if (k === "Escape") { if (document.fullscreenElement) return; if (el.classList.contains("panel")) panelClose(); else close(); }
    else hit = false;
    if (hit) { e.preventDefault(); e.stopPropagation(); wake(); }
  }

  // ---------------------------------------------------------------- open / close
  function open(t, opts) {
    ui(); if (P) stop(true);
    P = { t: t, opts: null, qi: 0, sub: null, subs: [], acts: {}, played: false, wait0: 0, at: 0, ep: null, gen: (P && P.gen || 0) + 1 };
    head(t.title, ""); el.querySelector(".vpart").style.backgroundImage = t.backdrop || t.poster ? "url('" + String(t.backdrop || t.poster).replace(/'/g, "%27") + "')" : "none";
    el.querySelector(".vpsub").innerHTML = ""; el.classList.add("on", "load", "start"); el.classList.remove("calm", "panel", "next", "hidecur");
    el.querySelector('[data-k="eps"]').style.display = el.querySelector('[data-k="next"]').style.display = "none";
    msg((opts && opts.msg) || "Getting it ready…");
    if (!backing && (!history.state || !history.state.vpp)) history.pushState({ vpp: 1, d: history.state && history.state.d }, "");
    B.paint(); wake(true);
    return P;
  }
  function stop(keep) {
    if (!P) return; save(true); clearInterval(P.nextT); P.dead = 1;
    try { V.pause(); } catch (e) {} if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
    V.removeAttribute("src"); try { V.load(); } catch (e) {}
    if (!keep) { P = null; }
  }
  function close(fromPop) {
    if (!el || !el.classList.contains("on")) return false;
    stop(); el.classList.remove("on", "panel", "next"); if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    if (!fromPop && history.state && history.state.vpp) { backing = true; history.back(); }
    if (window.VS && VS.onPlayerClose) try { VS.onPlayerClose(); } catch (e) {}
    return true;
  }
  function popped() {
    if (backing) { backing = false; if (el && el.classList.contains("on")) history.pushState({ vpp: 1, d: history.state && history.state.d }, ""); return true; }   // our own "back" from closing (a new one may already be open)
    if (el && el.classList.contains("on")) { close(true); return true; } return false;
  }
  function live(p) { return P === p && !p.dead; }

  // ---------------------------------------------------------------- playing a FebBox file
  function qLabel(o) { var n = { ORG: "Original", "4K": "4K", "1080p": "1080p", "720p": "720p", "360p": "360p" }[o.q] || o.q; return n + (QPREF === "auto" ? "" : ""); }
  function choose(o) {
    if (QPREF !== "auto") for (var i = 0; i < o.length; i++) if (o[i].q === QPREF) return i;
    // a computer: the best transcoded copy (the original file is often a format browsers can't play)
    var pref = ["1080p", "4K", "720p", "360p"];
    for (var k = 0; k < pref.length; k++) for (var j = 0; j < o.length; j++) if (o[j].q === pref[k]) return j;
    return 0;
  }
  function loadHls(cb) {
    if (window.Hls) return cb(window.Hls);
    if (!HlsP) HlsP = new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.17/hls.min.js"; s.onload = function () { ok(window.Hls); }; s.onerror = no; document.head.appendChild(s); });
    HlsP.then(cb, function () { cb(null); });
  }
  function source(url, at) {
    if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
    P.at = at || 0; P.wait0 = Date.now(); el.classList.add("load");
    var isH = /\.m3u8(\?|$)/i.test(url);
    if (isH && !V.canPlayType("application/vnd.apple.mpegurl")) {
      var p = P; loadHls(function (H) { if (!live(p)) return; if (!H || !H.isSupported()) return down("error");
        hls = new H({ startPosition: at || -1 }); hls.loadSource(url); hls.attachMedia(V); hls.on(H.Events.ERROR, function (ev, d) { if (d && d.fatal) down("error"); });
        var pr = V.play(); if (pr && pr.catch) pr.catch(function () {}); });
      return;
    }
    V.src = url; V.load(); var pr2 = V.play(); if (pr2 && pr2.catch) pr2.catch(function () {});
  }
  function down(why) {
    var p = P; if (!p || !p.opts) return;
    if (p.qi >= p.opts.length - 1) { if (why === "error") msg("<b>This video won’t play here</b>FebBox’s copies of this file didn’t play in this browser.", [["Open on FebBox", function () { window.open(FB + "/share/" + (p.t.shareKey || ""), "_blank"); }], ["Close", close]]); return; }
    var at = V.currentTime || p.at || 0; p.qi++; note("Switched to " + qLabel(p.opts[p.qi]) + (why === "error" ? " — the other copy didn’t play in this browser" : " so it plays smoothly"), 4000);
    source(p.opts[p.qi].url, at);
  }
  // resume: where you stopped in this file
  function resumeAt(fid) { var p = POS[fid]; return p && !p.fin && p.t > 30 ? Math.max(0, p.t - 4) : 0; }
  function save(persist, ended) {
    var p = P; if (!p || !p.f || !V.duration || !isFinite(V.duration)) return;
    var t = V.currentTime, d = V.duration, fin = ended || t > d - Math.max(90, d * 0.04);
    POS[p.f.fid] = { t: Math.round(t), d: Math.round(d), at: Date.now(), tid: p.t.id, s: p.ep ? p.ep.s : 0, e: p.ep ? p.ep.n : 0, fin: fin ? 1 : 0 };
    LAST[p.t.id] = { fid: p.f.fid, s: p.ep ? p.ep.s : 0, e: p.ep ? p.ep.n : 0, fin: fin ? 1 : 0, at: Date.now() };
    var ks = Object.keys(POS); if (ks.length > 400) { ks.sort(function (a, b) { return POS[a].at - POS[b].at; }); delete POS[ks[0]]; }
    if (persist) { sv("pos", POS); sv("last", LAST); }
  }
  // play one FebBox file (f = {fid, name}); ep = episode or null; from = seconds or null (resume)
  function playFile(f, ep, from) {
    var p = P; if (!p) return;
    if (p.f && p.f.fid !== f.fid) { save(true); try { V.pause(); } catch (e) {} }
    p.f = f; p.ep = ep || null; p.opts = null; p.played = false; p.sub = null; p.subs = []; p.ref = null; p.found = null; clearInterval(p.nextT); el.classList.remove("next");
    el.querySelector(".vpsub").innerHTML = ""; el.classList.add("load");
    head(p.t.title, ep ? "S" + ep.s + ":E" + ep.n + (ep.title && !/^Episode \d+$/.test(ep.title) ? " · " + ep.title : "") : "");
    el.querySelector('[data-k="next"]').style.display = ep && nextEp() ? "" : "none";
    el.querySelector('[data-k="eps"]').style.display = ep ? "" : "none";
    msg(p.played ? "" : "Starting…");
    fbOpts(f.fid, function (o, why) {
      if (!live(p) || p.f !== f) return;
      if (!o || !o.length) return msg("<b>Couldn’t start this video</b>" + esc(why ? "FebBox: " + why : "Try again in a moment."), [["Try again", function () { playFile(f, ep, from); }], ["Close", close]]);
      p.opts = o; p.qi = choose(o); msg("");
      source(o[p.qi].url, from != null ? from : resumeAt(f.fid));
      var r = resumeAt(f.fid); if (from == null && r > 0) note("Resumed at " + clock(r) + ' <button data-act="restart">Start over</button>', 6000);
      B.paint();
    });
    p.acts.restart = function () { V.currentTime = 0; el.querySelector(".vpnote").classList.remove("on"); };
    fbSubsList(f.fid, function (l) { if (!live(p) || p.f !== f) return; p.subs = l; autoSub(); });
  }

  // ---------------------------------------------------------------- FebBox (through the helper / app)
  function fbReq(path, method, body) {
    return pass().fb(path, method, body).then(function (r) { if (!r || r.text == null) return null; return r.text; }, function () { return null; });
  }
  function fbJ(path, cb, method, body) { fbReq(path, method, body).then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) {} cb(j); }); }
  function fbParse(html) {
    var out = []; try { var d = new DOMParser().parseFromString(html || "", "text/html");
      [].forEach.call(d.querySelectorAll("li[data-id]"), function (li) { var n = li.querySelector(".name"), i = li.querySelector(".info");
        out.push({ fid: li.getAttribute("data-id"), dir: li.classList.contains("dir"), val: li.getAttribute("data-val") || ("parent_id=" + li.getAttribute("data-id")),
          name: n ? n.textContent.trim() : "", size: i ? i.textContent.trim() : "", time: +li.getAttribute("data-time") || 0 }); }); } catch (e) {}
    return out;
  }
  function fbList(val, done, page, acc, max) {
    page = page || 1; acc = acc || []; max = max || 25;
    fbJ("/console/file_list_ajax?" + val + (page > 1 ? "&page=" + page : ""), function (j) {
      if (!j || j.code !== 1) return done(page > 1 ? acc : null);
      var it = fbParse(j.html); acc = acc.concat(it);
      if (it.length >= 20 && page < max) fbList(val, done, page + 1, acc, max); else done(acc);
    });
  }
  function fbOpts(fid, done) {
    fbJ("/console/video_quality_list?fid=" + encodeURIComponent(fid), function (j) {
      if (!j || j.code !== 1) return done(null, j && j.msg);
      var o = []; try { var d = new DOMParser().parseFromString(j.html, "text/html");
        [].forEach.call(d.querySelectorAll("[data-quality]"), function (e) { var sp = e.querySelector(".speed span"), sz = e.querySelector(".size"), m = ((sp && sp.textContent) || "").match(/([\d.]+)\s*(KB|MB|GB)/i);
          var u = e.getAttribute("data-url"); if (u) o.push({ q: e.getAttribute("data-quality"), url: u, mbps: m ? (+m[1]) * (/kb/i.test(m[2]) ? 1 / 1024 : /gb/i.test(m[2]) ? 1024 : 1) : 0, size: sz ? sz.textContent.trim() : "" }); }); } catch (e) {}
      done(o);
    });
  }
  function fbSubsList(fid, done) {
    fbReq("/console/player", "POST", "fid=" + encodeURIComponent(fid) + "&share=&imdb_id=&quality=").then(function (r) {
      if (!r) return done([]); var out = [], seen = {};
      try { var h = r.replace(/\\u003C/g, "<").replace(/\\u003E/g, ">").replace(/\\u0026/g, "&").replace(/\\"/g, '"').replace(/\\\//g, "/");
        var re = /<li ([^>]*data-sid="[^"]*"[^>]*)>\s*<p[^>]*>([^<]*)/g, mm;
        while ((mm = re.exec(h))) { var at = {}; mm[1].replace(/([\w-]+)="([^"]*)"/g, function (_, k, v) { at[k] = v; }); var u = at["data-url"], sid = at["data-sid"];
          if (!u || !/^https?:/.test(u) || seen[sid]) continue; seen[sid] = 1;
          out.push({ sid: sid, url: u, lang: (at["data-language"] || at["data-lang"] || "Subtitles").replace(/-/g, " "), delay: +at["data-delay"] || 0, name: (mm[2] || "").trim(), src: "febbox" }); } } catch (e) {}
      done(out);
    });
  }
  function fbUser(cb) { fbJ("/console/user_info", function (u) { cb(u && u.code === 1 && u.user ? (u.user.nickname || u.user.username || "FebBox") : null, !!u); }); }
  // ---- names → seasons / episodes / versions (the Fire TV app's rules) ----
  function fbSE(n) { var m = n.match(/s(\d{1,2})[ ._-]*e(\d{1,3})/i) || n.match(/\b(\d{1,2})x(\d{2,3})\b/); return m ? { s: +m[1], e: +m[2] } : null; }
  var FBJUNK = /(^|[ ._\-\[(])(2160p|1080p|720p|576p|480p|360p|4k|uhd|web|webrip|web-dl|webdl|hdtv|bluray|blu-ray|brrip|bdrip|dvdrip|hdrip|amzn|nf|hulu|dsnp|hmax|atvp|hevc|x265|x264|h[ .]?26[45]|ddp|dd[ .]?[25][ .][01]|aac|dts|10bit|proper|repack|remux|hdr|dv|atmos|yify|rarbg|tc|ts|cam|telesync|multi|dual|esubs?|subbed|internal|limited|extended|uncut)([ ._\-\])]|$).*$/i;
  function fbScore(n) { var l = n.replace(VEXT, "").toLowerCase(), s = 15;
    if (/2160p|\b4k\b|uhd/.test(l)) s = 40; else if (/1080p/.test(l)) s = 30; else if (/720p/.test(l)) s = 20; else if (/480p|360p/.test(l)) s = 5;
    if (/telesync|hdcam|hdts|\bcam\b|\bts\b|\btc\b/.test(l)) s -= 60; return s; }
  function verLabel(f) { var l = f.name.toLowerCase(), p = [];
    p.push(/2160p|\b4k\b|uhd/.test(l) ? "4K" : /1080p/.test(l) ? "1080p" : /720p/.test(l) ? "720p" : /480p|360p/.test(l) ? "SD" : "Video");
    if (/\bdv\b|dolby.?vision/.test(l)) p.push("Dolby Vision"); else if (/hdr/.test(l)) p.push("HDR");
    if (/atmos/.test(l)) p.push("Atmos"); else if (/dts/.test(l)) p.push("DTS");
    if (/telesync|hdcam|\bcam\b|\bts\b|\btc\b/.test(l)) p.push("Cam copy"); if (f.size) p.push(f.size); return p.join(" · "); }
  // a folder → {kind:"movie", versions} or {kind:"show", seasons:[{n, val|files}]}
  function resolve(item, done, depth) {
    if (!item.dir) return done({ kind: "movie", versions: [{ fid: item.fid, name: item.name, size: item.size }] });
    fbList(item.val, function (kids) {
      if (!kids) return done(null);
      var dirs = kids.filter(function (k) { return k.dir; }), files = kids.filter(function (k) { return !k.dir && VEXT.test(k.name); }), ss = [];
      dirs.forEach(function (d) { var m = d.name.match(/(\d+)/); if (m && /season|^s\d+$|series|^\d+$/i.test(d.name)) ss.push({ n: +m[1], val: d.val }); });
      var withSE = files.filter(function (k) { return fbSE(k.name); });
      if (withSE.length >= 2 || (withSE.length && ss.length)) { var by = {}; withSE.forEach(function (k) { var x = fbSE(k.name); (by[x.s] = by[x.s] || []).push(k); });
        Object.keys(by).forEach(function (n) { if (!ss.some(function (s) { return s.n === +n; })) ss.push({ n: +n, files: by[n] }); }); }
      if (ss.length) { ss.sort(function (a, b) { return a.n - b.n; }); return done({ kind: "show", seasons: ss }); }
      if (files.length) return done({ kind: "movie", versions: files.map(function (k) { return { fid: k.fid, name: k.name, size: k.size }; }).sort(function (a, b) { return fbScore(b.name) - fbScore(a.name); }) });
      if (dirs.length === 1 && (depth || 0) < 2) return resolve(dirs[0], done, (depth || 0) + 1);
      done(null);
    });
  }
  var EPC = {};
  function episodes(se, done) {
    var k = se.val || ("f:" + se.n + ":" + (se.files || []).map(function (f) { return f.fid; }).join()); if (EPC[k]) return done(EPC[k]);
    function build(files) {
      var by = {}, groups = [];
      (files || []).filter(function (f) { return !f.dir && VEXT.test(f.name); }).forEach(function (f, i) { var x = fbSE(f.name), key = x ? x.s + "x" + x.e : "f" + i;
        if (!by[key]) { by[key] = { x: x, files: [] }; groups.push(by[key]); } by[key].files.push({ fid: f.fid, name: f.name, size: f.size }); });
      var eps = groups.map(function (g, i) { g.files.sort(function (a, b) { return fbScore(b.name) - fbScore(a.name); }); var best = g.files[0], n = g.x ? g.x.e : i + 1;
        var nm = best.name.replace(VEXT, ""), m = nm.match(/s\d{1,2}[ ._-]*e\d{1,3}[ ._-]+(.+)$/i), ttl = m ? m[1].replace(FBJUNK, "").replace(/[._]+/g, " ").replace(/\s+/g, " ").trim() : "";
        return { s: g.x ? g.x.s : se.n, n: n, title: ttl || "Episode " + n, f: best, alts: g.files }; });
      eps.sort(function (a, b) { return a.s - b.s || a.n - b.n; }); EPC[k] = eps; done(eps);
    }
    if (se.files) build(se.files); else fbList(se.val, function (f) { if (!f) return done(null); build(f); });
  }
  function nextEp() {
    var p = P; if (!p || !p.ep || !p.eps) return null; var i = p.eps.indexOf(p.ep);
    if (i >= 0 && p.eps[i + 1]) return p.eps[i + 1];
    return null;
  }
  function goNext() {
    var p = P, nx = nextEp(); clearInterval(p && p.nextT); el.classList.remove("next");
    if (nx) return playFile(nx.f, nx, 0);
    if (p && p.show && p.ep) {   // the next season
      var si = p.show.seasons.indexOf(p.season), ns = p.show.seasons[si + 1]; if (!ns) return note("That was the last episode");
      episodes(ns, function (eps) { if (!live(p) || !eps || !eps.length) return; p.season = ns; p.eps = eps; playFile(eps[0].f, eps[0], 0); });
    }
  }
  function upNext() {
    var p = P, nx = nextEp(); if (!nx) { if (p.ep) goNext(); return; }
    var n = 8, box = el.querySelector(".vpnext"); box.querySelector("b").textContent = "S" + nx.s + ":E" + nx.n + (nx.title && !/^Episode \d+$/.test(nx.title) ? " · " + nx.title : "");
    el.classList.add("next"); box.querySelector("[data-nextnow]").textContent = "Play now · " + n;
    p.nextT = setInterval(function () { if (!live(p)) return clearInterval(p.nextT); if (--n <= 0) { clearInterval(p.nextT); goNext(); } else box.querySelector("[data-nextnow]").textContent = "Play now · " + n; }, 1000);
  }

  // ---- the whole way from a ShowBox title to the picture ----
  var MAP = ld("fbmap", {});   // share key → your FebBox item (so a title is saved only once)
  function sharedName(key, cb) { fbJ("/console/file_share_query?key=" + encodeURIComponent(key) + "&pwd=", function (q) { cb(q && q.code === 1 ? q : null, q && q.msg); }); }
  function findInRoot(name, cb) {
    fbList("parent_id=0", function (items) { var n = String(name || "").toLowerCase().trim(); cb((items || []).filter(function (x) { return x.name.toLowerCase().trim() === n; })[0] || null, items); }, 1, [], 4);
  }
  function feb(t, toast) {
    var p = open(t, { msg: "Getting it from ShowBox…" });
    function step() {
      if (!live(p)) return;
      if (!t.shareKey) {
        if (t.keyNone) return msg("<b>No FebBox copy right now</b>ShowBox has no FebBox link for this title at the moment.", [["Close", close]]);
        return VSB.prep(t, null, function () { if (!live(p)) return; if (t.shareKey) step(); else msg("<b>No FebBox copy right now</b>ShowBox has no FebBox link for this title" + (t.keyNone ? "" : " — or ShowBox didn’t answer") + ".", [["Try again", function () { t.keyNone = 0; step(); }], ["Close", close]]); });
      }
      msg("Checking your FebBox…");
      fbUser(function (name, reached) {
        if (!live(p)) return;
        if (!reached) return msg("<b>FebBox didn’t answer</b>Check your connection and try again.", [["Try again", step], ["Close", close]]);
        if (!name) return signIn(p, step);
        var key = t.shareKey, m = MAP[key];
        if (m) return go(m);
        msg("Finding it in your FebBox…");
        sharedName(key, function (q, why) {
          if (!live(p)) return;
          if (!q) return msg("<b>This FebBox copy is gone</b>" + esc(why || "FebBox couldn’t open ShowBox’s share."), [["Close", close]]);
          var f = q.share_file || {}, name0 = f.file_name || "";
          findInRoot(name0, function (hit) {
            if (!live(p)) return;
            if (hit) return keep(hit);
            msg("Adding it to your FebBox…");
            var ids = f.fid || f.fids || f.file_ids || []; if (!Array.isArray(ids)) ids = String(ids).split(",").filter(Boolean);
            fbJ("/console/file_share_save?key=" + encodeURIComponent(q.key || key) + "&pwd=" + encodeURIComponent(q.pwd || "") + "&parent_id=0&fids=" + encodeURIComponent(JSON.stringify(ids)), function (r) {
              if (!live(p)) return;
              findInRoot(name0, function (hit2, items) {
                if (!live(p)) return;
                if (hit2) return keep(hit2);
                if (r && r.code === 1 && items && items[0]) return keep(items[0]);   // saved to the top of your FebBox
                msg("<b>FebBox didn’t save it</b>" + esc((r && r.msg) || "Try again in a moment."), [["Try again", step], ["Close", close]]);
              });
            });
          });
        });
      });
    }
    function keep(item) { MAP[t.shareKey] = { fid: item.fid, dir: item.dir, val: item.val, name: item.name, size: item.size }; var ks = Object.keys(MAP); if (ks.length > 300) delete MAP[ks[0]]; sv("fbmap", MAP); go(MAP[t.shareKey]); }
    function go(item) {
      msg("Opening…");
      resolve(item, function (r) {
        if (!live(p)) return;
        if (!r) { delete MAP[t.shareKey]; sv("fbmap", MAP); return msg("<b>Couldn’t open it in your FebBox</b>It may have been moved or deleted there.", [["Try again", step], ["Close", close]]); }
        p.show = r.kind === "show" ? r : null; p.versions = r.versions || null;
        if (r.kind === "movie") { var c = ld("ver", {})[t.id], v = r.versions.filter(function (x) { return x.fid === c; })[0] || r.versions[0]; return playFile(v, null, null); }
        var last = LAST[t.id], si = 0; if (last) r.seasons.forEach(function (s, i) { if (s.n === last.s) si = i; });
        episodes(r.seasons[si], function (eps) {
          if (!live(p)) return; if (!eps || !eps.length) return msg("<b>No episodes found</b>", [["Close", close]]);
          p.season = r.seasons[si]; p.eps = eps; var i = 0;
          if (last) { eps.forEach(function (e, k) { if (e.n === last.e) i = k; }); if (last.fin) { if (eps[i + 1]) i++; else if (r.seasons[si + 1]) { p.ep = eps[i]; return goNext(); } } }
          var ep = eps[i], pos = POS[ep.f.fid]; playFile(ep.f, ep, pos && !pos.fin ? null : 0);
        });
      });
    }
    step();
  }
  function signIn(p, then) {
    msg("<b>Sign in to FebBox</b>Vesper plays FebBox here with your own FebBox account. Sign in once in the window that opens — it closes by itself.",
      [["Sign in to FebBox", function () {
        msg("<b>Waiting for FebBox…</b>Finish signing in in the FebBox window.", [["Cancel", close]]);
        pass().fbSignIn().then(function (ok) { if (!live(p)) return; if (ok) then(); else signIn(p, then); });
      }], ["Open on FebBox instead", function () { var k = p.t.shareKey; close(); window.open(FB + "/share/" + k, "_blank"); }]]);
  }

  // ---------------------------------------------------------------- side panel: episodes, quality, subtitles
  function panel(which) {
    if (!P) return; var p = P; p.pan = which; el.classList.add("panel"); wake(true);
    var h = el.querySelector(".vpph b"), b = el.querySelector(".vppb"), html = "";
    if (which === "q") {
      h.textContent = "Quality";
      html += '<button class="vpo' + (QPREF === "auto" ? " on" : "") + '" data-act="q" data-v="auto"><span class="vpck">' + (QPREF === "auto" ? "✓" : "") + "</span><div><b>Automatic</b><small>The best copy that plays smoothly here</small></div></button>";
      (p.opts || []).forEach(function (o, i) { html += '<button class="vpo' + (i === p.qi ? " on" : "") + '" data-act="q" data-v="' + esc(o.q) + '"><span class="vpck">' + (i === p.qi ? "✓" : "") + "</span><div><b>" + esc(qLabel(o)) + "</b><small>" + esc([o.size, o.q === "ORG" ? "the file as it is — may not play in a browser" : ""].filter(Boolean).join(" · ")) + "</small></div></button>"; });
      if (p.versions && p.versions.length > 1) { html += '<div class="vph">Version</div>'; p.versions.forEach(function (v) { var on = p.f && v.fid === p.f.fid; html += '<button class="vpo' + (on ? " on" : "") + '" data-act="ver" data-v="' + esc(v.fid) + '"><span class="vpck">' + (on ? "✓" : "") + "</span><div><b>" + esc(verLabel(v)) + "</b><small>" + esc(v.name) + "</small></div></button>"; }); }
      p.acts.q = function (a) { QPREF = a.dataset.v; sv("q", QPREF); if (p.opts) { var ni = choose(p.opts); if (ni !== p.qi) { p.qi = ni; source(p.opts[ni].url, V.currentTime); } } panel("q"); };
      p.acts.ver = function (a) { var v = p.versions.filter(function (x) { return x.fid === a.dataset.v; })[0]; if (!v) return; var vv = ld("ver", {}); vv[p.t.id] = v.fid; sv("ver", vv); panelClose(); playFile(v, null, null); };
    } else if (which === "eps") {
      h.textContent = "Episodes";
      if (p.show && p.show.seasons.length > 1) html += '<select class="vpsel" data-chg="season">' + p.show.seasons.map(function (s) { return '<option value="' + s.n + '"' + (s === p.season ? " selected" : "") + ">Season " + s.n + "</option>"; }).join("") + "</select>";
      (p.eps || []).forEach(function (e) { var on = p.ep && e.f.fid === p.ep.f.fid, ps = POS[e.f.fid], pr = ps && ps.d ? (ps.fin ? 1 : ps.t / ps.d) : 0;
        html += '<button class="vpo' + (on ? " on" : "") + '" data-act="ep" data-v="' + esc(e.f.fid) + '"><span class="vpep">' + e.n + "</span><div><b>" + esc(e.title) + "</b><small>" + esc(verLabel(e.f)) + "</small>" + (pr > 0.02 ? '<span class="vpeb"><i style="width:' + Math.round(pr * 100) + '%"></i></span>' : "") + "</div></button>"; });
      p.acts.ep = function (a) { var e = (p.eps || []).filter(function (x) { return x.f.fid === a.dataset.v; })[0]; if (e) { panelClose(); var ps = POS[e.f.fid]; playFile(e.f, e, ps && !ps.fin ? null : 0); } };
      p.acts.season = function (s) { var se = p.show.seasons.filter(function (x) { return x.n === +s.value; })[0]; if (!se) return; b.innerHTML = '<div class="vpnote2">Loading…</div>'; episodes(se, function (eps) { if (!live(p)) return; p.season = se; p.eps = eps || []; panel("eps"); }); };
    } else if (which === "subs") { h.textContent = "Subtitles"; html = subPanel(p); }
    else if (which === "keys") { h.textContent = "Subtitle sources"; html = keysPanel(p); }
    b.innerHTML = html;
  }
  function panelClose() { el.classList.remove("panel"); if (P) P.pan = null; wake(); }

  // ---------------------------------------------------------------- subtitles
  var LANGS = { en: "English", es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", ko: "Korean", ja: "Japanese", zh: "Chinese", hi: "Hindi", ar: "Arabic", ru: "Russian", tr: "Turkish", id: "Indonesian", th: "Thai", vi: "Vietnamese", nl: "Dutch", pl: "Polish", sv: "Swedish" };
  function subKey(p) { return p.t.id + (p.ep ? ":" + p.ep.s + ":" + p.ep.n : ""); }
  function setSub(sub, user) {
    var p = P; if (!p) return; p.sub = sub || null; p.subI = -1; el.querySelector(".vpsub").innerHTML = "";
    if (user) { var k = subKey(p); if (!sub) SUBOWN[k] = "off"; else if (sub.src === "own" || sub.src === "web" || sub.src === "tr") SUBOWN[k] = { n: sub.name, c: sub.raw || sub.cues, src: sub.src, off: sub.off || 0 }; else delete SUBOWN[k];
      var ks = Object.keys(SUBOWN); if (ks.length > 40) delete SUBOWN[ks[0]]; try { sv("subown", SUBOWN); } catch (e) { SUBOWN = {}; } }
    if (sub && !sub.cues && sub.url) loadSubUrl(p, sub);
    B.paint(); if (p.pan === "subs") panel("subs");
  }
  function getText(url, lang) {   // FebBox's subtitle files: straight from the page, else through the helper
    return fetch(url).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { return VSUB.decodeText(b, window.SubFind && lang ? SubFind.canon(lang) : ""); })
      .catch(function () { return pass().fb(url).then(function (r) { if (!r || r.text == null) throw new Error("load"); return r.text; }); });
  }
  function loadSubUrl(p, sub, quiet) {
    return getText(sub.url, sub.lang || sub.l).then(function (txt) { sub.cues = VSUB.parse(txt); if (sub.delay) sub.cues = VSUB.apply(sub.cues, 1, sub.delay); if (!sub.cues.length && !quiet && live(p)) note("This subtitle file is empty — try another"); if (live(p) && p.pan === "subs") panel("subs"); return sub.cues; },
      function () { if (!quiet && live(p) && p.sub === sub) note("Couldn’t load these subtitles"); return null; });
  }
  // FebBox's own: English titles start without subtitles; others start in your language when FebBox has it
  function autoSub() {
    var p = P; if (!p) return; var k = subKey(p), saved = SUBOWN[k];
    // a reference track for syncing found subtitles: FebBox's own (English first, else any)
    var ref = p.subs.filter(function (s) { return /^en/i.test(s.lang); })[0] || p.subs[0];
    if (ref) loadSubUrl(p, ref, true).then(function (c) { if (live(p) && c && c.length > 30) { p.ref = c; if (p.pan === "subs") panel("subs"); } });
    if (saved === "off") return;
    if (saved && saved.c) { var cues = typeof saved.c === "string" ? VSUB.parse(saved.c) : saved.c; return setSub({ name: saved.n, cues: cues, src: saved.src, off: saved.off || 0 }); }
    var want = LANGS[SUBLANG] || "English", cc = p.t.countries || [], en = cc.length ? cc.some(function (c) { return /^(US|GB|CA|AU|IE|NZ)$/.test(c); }) : true;
    if (en && SUBLANG === "en") return;
    var hit = p.subs.filter(function (x) { return x.lang.toLowerCase().indexOf(want.toLowerCase()) === 0; })[0];
    if (hit) setSub(hit); else if (VSUB.helper()) findSubs(true);
  }
  function subTick() {
    var p = P; if (!p || !p.sub || !p.sub.cues) return;
    var t = V.currentTime - (p.sub.off || 0), c = VSUB.at(p.sub.cues, t), box = el.querySelector(".vpsub");
    if (c !== p.subC) { p.subC = c; box.classList.toggle("top", !!(c && c.top)); box.innerHTML = c ? "<span>" + esc(c.text).replace(/&lt;(\/?)(i|b|u)&gt;/gi, "<$1$2>").replace(/\n/g, "<br>") + "</span>" : ""; }
  }
  function nudge(d) { var p = P; if (!p || !p.sub) return; p.sub.off = Math.round(((p.sub.off || 0) + d) * 100) / 100; p.subC = null; subTick();
    note("Subtitle timing " + (p.sub.off >= 0 ? "+" : "") + p.sub.off.toFixed(1) + " s · G earlier / H later", 1600);
    if (p.sub.src === "own" || p.sub.src === "web" || p.sub.src === "tr") { var k = subKey(p); if (SUBOWN[k] && SUBOWN[k].c) { SUBOWN[k].off = p.sub.off; sv("subown", SUBOWN); } }
    if (p.pan === "subs") panel("subs"); }
  function query(p) { var t = p.t; return { title: t.title, year: t.year, imdb: /^tt\d+$/.test(t.imdb_id || "") ? t.imdb_id : null, season: p.ep ? p.ep.s : null, episode: p.ep ? p.ep.n : null, isShow: t.type === "SHOW", lang: SUBLANG }; }
  function findSubs(auto) {
    var p = P; if (!p) return; var gen = p.f && p.f.fid;
    p.found = { busy: 1, status: "Searching…" }; if (p.pan === "subs") panel("subs");
    function stale() { return !live(p) || (p.f && p.f.fid) !== gen; }
    function go() {
      VSUB.find(query(p), { ref: p.ref, dur: V.duration || 0, stale: stale, onStatus: function (s) { if (stale()) return; p.found.status = s; if (p.pan === "subs") panel("subs"); } }).then(function (r) {
        if (stale() || !r) return;
        if (r.nokeys) { p.found = { nokeys: 1 }; if (!auto && p.pan === "subs") panel("subs"); return; }
        p.found = { results: r.results || [], why: r.why || "" };
        if (r.cues) { var c = VSUB.apply(r.cues, r.scale, 0); setSub({ name: r.name, cues: c, raw: null, src: "web", off: r.offset || 0, synced: r.synced, score: r.score }, !auto);
          p.found.status = r.synced ? "Synced to this video — " + Math.round(r.score * 100) + "% of lines line up" + (Math.abs(r.offset) >= 0.2 ? " (moved " + (r.offset > 0 ? "+" : "") + r.offset.toFixed(1) + " s)" : "") + (r.scale !== 1 ? ", frame rate corrected" : "") + "." : "Loaded — timing couldn’t be checked; nudge with G / H if needed.";
          if (!auto || !p.sub) note("Subtitles: " + esc(r.name).slice(0, 60), 3000); }
        if (p.pan === "subs") panel("subs");
      }, function (e) { if (stale()) return; p.found = { error: String(e.message || e) }; if (p.pan === "subs") panel("subs"); });
    }
    if (!p.ref && p.subs.length) setTimeout(function () { if (!stale()) go(); }, 1500); else go();   // give FebBox's own a moment to arrive as the timing reference
  }
  function subPanel(p) {
    var h = "", cur = p.sub, k = 0;
    function opt(on, act, v, title, small) { return '<button class="vpo' + (on ? " on" : "") + '" data-act="' + act + '" data-v="' + esc(v) + '"><span class="vpck">' + (on ? "✓" : "") + "</span><div><b>" + esc(title) + "</b>" + (small ? "<small>" + esc(small) + "</small>" : "") + "</div></button>"; }
    h += opt(!cur, "suboff", "", "Off", "");
    if (cur && (cur.src === "own" || cur.src === "web" || cur.src === "tr")) h += opt(true, "noop", "", cur.name, cur.src === "own" ? "Your file" : cur.src === "tr" ? "Translated on this computer" : cur.synced ? "Found online · synced to this video" : "Found online");
    if (cur && cur.cues) h += '<div class="vpsync"><button data-act="nudge" data-v="-0.5">− 0.5 s</button><span>' + (cur.off ? (cur.off > 0 ? "+" : "") + cur.off.toFixed(1) + " s" : "In time") + '</span><button data-act="nudge" data-v="0.5">+ 0.5 s</button></div>' +
      '<div class="vpnote2">Early or late? G / H move them 0.1 s (Shift: 1 s).' + (p.ref && cur.src !== "febbox" ? ' <a href="#" data-act="resync" style="color:#fff">Re-sync to the video</a>' : "") + "</div>";
    if (p.subs.length) { h += '<div class="vph">From FebBox</div>'; p.subs.forEach(function (s, i) { h += opt(cur === s, "subfb", i, s.lang, s.name && s.name !== s.lang ? s.name : ""); }); }
    h += '<div class="vph">Find online</div>';
    var helperOk = !!VSUB.helper(), f = p.found;
    h += '<select class="vpsel" data-chg="sublang">' + Object.keys(LANGS).map(function (c) { return '<option value="' + c + '"' + (c === SUBLANG ? " selected" : "") + ">" + LANGS[c] + "</option>"; }).join("") + "</select>";
    if (!helperOk) h += '<div class="vpnote2">Finding subtitles online needs the Vesper helper or the laptop app.</div>';
    else if (f && f.nokeys) h += '<div class="vpnote2">Add a free SubDL or OpenSubtitles key first — they stay in the helper / app, not on the website.</div><div class="vprowb"><button class="pri" data-act="keys">Add subtitle keys</button></div>';
    else {
      h += '<div class="vprowb"><button class="pri" data-act="find">' + (f && f.busy ? "Searching…" : "Find the best match") + '</button><button data-act="keys">Keys</button></div>';
      if (f && f.busy) h += '<div class="vpnote2">' + esc(f.status || "") + "</div>";
      else if (f && f.error) h += '<div class="vpnote2 err">' + esc(f.error) + "</div>";
      else if (f && f.status) h += '<div class="vpnote2">' + esc(f.status) + "</div>";
      else if (f && f.why) h += '<div class="vpnote2">' + esc(f.why) + "</div>";
      else h += '<div class="vpnote2">' + (p.ref ? "Found subtitles are checked against this video’s timing (FebBox’s own track) and synced — wrong episodes and other cuts are skipped." : "SubDL, OpenSubtitles and Wyzie, by IMDb id" + (p.ep ? ", season and episode" : "") + ".") + "</div>";
      if (f && f.results && f.results.length) f.results.slice(0, 15).forEach(function (r, i) { h += opt(false, "subweb", i, r.release || r.title || "Subtitle", r.source + (r.hi ? " · for the deaf" : "") + (r.downloads ? " · " + r.downloads + " downloads" : "")); });
    }
    if (p.ref && VSUB.canTranslate() && SUBLANG !== (p.refLang || VSUB.detectLang(p.ref))) h += '<div class="vprowb"><button data-act="translate">Translate FebBox’s subtitles into ' + esc(LANGS[SUBLANG] || SUBLANG) + "</button></div>";
    h += '<div class="vph">Your own file</div><div class="vprowb"><label>Load a subtitle file (.srt .vtt .ass .zip)<input type="file" accept=".srt,.vtt,.ass,.ssa,.smi,.zip" data-chg="file" hidden></label></div>';
    h += '<div class="vph">Size</div><div class="vprowb">' + ["s", "m", "l"].map(function (z) { return '<button data-act="sz" data-v="' + z + '"' + (SUBSZ === z ? ' class="pri"' : "") + ">" + { s: "Small", m: "Medium", l: "Large" }[z] + "</button>"; }).join("") + "</div>";
    var A = p.acts;
    A.suboff = function () { setSub(null, true); };
    A.noop = function () {};
    A.subfb = function (a) { setSub(p.subs[+a.dataset.v], true); };
    A.nudge = function (a) { nudge(+a.dataset.v); };
    A.resync = function (a, e) { var s = p.sub; if (!s || !s.cues || !p.ref) return; var r = VSUB.resync(s.cues, p.ref); if (!r) return note("Couldn’t find a reliable sync — this subtitle may be for a different cut", 3500); s.cues = VSUB.apply(s.cues, r.scale, 0); s.off = r.offset; p.subC = null; note("Re-synced (" + Math.round(r.score * 100) + "% of lines line up)", 2500); panel("subs"); };
    A.find = function () { findSubs(false); };
    A.keys = function () { panel("keys"); };
    A.sublang = function (s) { SUBLANG = s.value; sv("sublang", SUBLANG); p.found = null; panel("subs"); };
    A.subweb = function (a) { var r = ((p.found || {}).results || [])[+a.dataset.v]; if (!r) return; note("Loading " + esc(r.release || "subtitle").slice(0, 50) + "…", 2000);
      VSUB.load(r, query(p), { ref: p.ref }).then(function (s) { if (!live(p)) return; setSub({ name: s.name, cues: VSUB.apply(s.cues, s.scale, 0), src: "web", off: s.offset, synced: s.synced }, true); note(s.synced ? "Loaded and synced to this video" : "Loaded" + (p.ref ? " — timing doesn’t match this video well; nudge with G / H" : ""), 3000); },
        function (e) { note(esc(String(e.message || e)), 3500); }); };
    A.translate = function () { var from = VSUB.detectLang(p.ref); note("Preparing Chrome’s translator (the first time it downloads a language model)…", 5000);
      VSUB.translate(p.ref, from, SUBLANG, function (i, n) { if (i >= 0 && live(p) && i % 100 === 0) note("Translating… " + i + "/" + n, 1500); }, function () { return !live(p); }).then(function (c) { if (!c || !live(p)) return; setSub({ name: "FebBox’s subtitles → " + (LANGS[SUBLANG] || SUBLANG), cues: c, src: "tr", off: 0 }, true); note("Translated on this computer — perfect timing", 3000); },
        function (e) { note(esc(String(e.message || e)), 4000); }); };
    A.file = function (inp) { var file = inp.files && inp.files[0]; if (!file) return; file.arrayBuffer().then(function (buf) { return VSUB.fromBuffer(buf, p.ep && p.ep.s, p.ep && p.ep.n); }).then(function (g) {
        var cues = g.text ? VSUB.parse(g.text, SUBLANG) : []; if (!cues.length) return note("No subtitles in that file", 3000);
        var r = p.ref && VSUB.resync(cues, p.ref); if (r) cues = VSUB.apply(cues, r.scale, 0);
        setSub({ name: file.name.slice(0, 60), cues: cues, raw: null, src: "own", off: r ? r.offset : 0 }, true); note(r ? "Your file — synced to this video" : "Your file is on", 2500); }, function (e) { note(esc(String(e.message || e)), 3000); }); };
    A.sz = function (a) { SUBSZ = a.dataset.v; sv("subsz", SUBSZ); el.setAttribute("data-sz", SUBSZ); panel("subs"); };
    return h;
  }
  function keysPanel(p) {
    var h = '<div class="vpnote2">Free keys from <b>subdl.com</b> (Account → API) and <b>opensubtitles.com</b> (Consumers → New consumer). They’re kept in the ' + (window.VesperDesktop ? "laptop app" : "Vesper helper") + " on this computer — never on the website. Leave a box empty to keep what’s there.</div>" +
      '<input class="vpin" data-k="subdlKey" placeholder="SubDL API key" autocomplete="off"><input class="vpin" data-k="osKey" placeholder="OpenSubtitles API key" autocomplete="off">' +
      '<input class="vpin" data-k="osUser" placeholder="OpenSubtitles username (more downloads a day)" autocomplete="off"><input class="vpin" data-k="osPass" type="password" placeholder="OpenSubtitles password" autocomplete="new-password">' +
      '<input class="vpin" data-k="wyzieKey" placeholder="Wyzie key (optional)" autocomplete="off"><div class="vprowb"><button class="pri" data-act="savekeys">Save</button><button data-act="back">Back</button></div><div class="vpnote2" data-kst></div>';
    VSUB.status().then(function (s) { var e = el.querySelector("[data-kst]"); if (!e || !s) return; e.textContent = "Saved now: " + (["SubDL", s.subdl, "OpenSubtitles", s.os, "OpenSubtitles sign-in", s.osLogin, "Wyzie", s.wyzie].reduce(function (a, x, i, arr) { if (i % 2 === 0 && arr[i + 1]) a.push(x); return a; }, []).join(", ") || "nothing yet"); });
    p.acts.savekeys = function () { var k = {}; [].forEach.call(el.querySelectorAll(".vpin"), function (i) { if (i.value.trim()) k[i.dataset.k] = i.value.trim(); i.value = ""; });
      VSUB.setKeys(k).then(function () { p.found = null; note("Saved in the " + (window.VesperDesktop ? "app" : "helper"), 2000); panel("subs"); }); };
    p.acts.back = function () { panel("subs"); };
    return h;
  }

  window.VP = { feb: feb, close: close, popped: popped, bar: bar, calmer: calmer, IC: IC, clock: clock,
    canFeb: function () { return can("fb") && !!window.VSB; }, can: can, on: function () { return !!(el && el.classList.contains("on")); } };
})();
