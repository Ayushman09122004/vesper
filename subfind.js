/* Vesper's subtitle finder: window.SubFind. No keys, no accounts.
   Two free lists are asked at the same time: OpenSubtitles (the public list, by IMDb id) and rezesubs.com (by TMDB id).
   Most films have many files per language, each timed for a different copy (web, Blu-ray, cinema recording…), so the
   first file is often seconds or even a minute off. Vesper loads a few, puts the ones whose lines start at the same
   moments into one group, and takes the group most good copies agree on. The other groups stay one press away as
   "another timing". With a reference (any track known to fit this video, in any language) the timing is matched to it.
   Lines: [{a: start, b: end, t: text (only <i> and <b> kept), top: shown at the top}], in seconds. */
(function () {
  "use strict";
  var OS = "https://opensubtitles-v3.strem.io/subtitles/", RZ = "https://rezesubs.com";

  // ---------- languages: one name for each, whatever a source calls it ----------
  var L3 = { eng: "english", spa: "spanish", spl: "spanish-la", por: "portuguese", pob: "portuguese-br", fre: "french", fra: "french", ger: "german", deu: "german",
    ita: "italian", kor: "korean", jpn: "japanese", chi: "chinese", zho: "chinese", zht: "chinese-trad", zhe: "chinese-bilingual", hin: "hindi", tam: "tamil",
    tel: "telugu", mal: "malayalam", kan: "kannada", ben: "bengali", mar: "marathi", guj: "gujarati", pan: "punjabi", urd: "urdu", nep: "nepali", sin: "sinhala",
    ara: "arabic", per: "persian", fas: "persian", heb: "hebrew", tur: "turkish", kur: "kurdish", ind: "indonesian", may: "malay", msa: "malay", tha: "thai",
    vie: "vietnamese", tgl: "filipino", fil: "filipino", khm: "khmer", lao: "lao", bur: "burmese", mya: "burmese", mon: "mongolian", rus: "russian", ukr: "ukrainian",
    bel: "belarusian", pol: "polish", cze: "czech", ces: "czech", slo: "slovak", slk: "slovak", slv: "slovenian", hrv: "croatian", scc: "serbian", srp: "serbian",
    bos: "bosnian", mac: "macedonian", mkd: "macedonian", bul: "bulgarian", rum: "romanian", ron: "romanian", hun: "hungarian", gre: "greek", ell: "greek",
    alb: "albanian", sqi: "albanian", dan: "danish", swe: "swedish", nor: "norwegian", fin: "finnish", ice: "icelandic", isl: "icelandic", dut: "dutch", nld: "dutch",
    est: "estonian", lav: "latvian", lit: "lithuanian", geo: "georgian", kat: "georgian", arm: "armenian", hye: "armenian", aze: "azerbaijani", azb: "azerbaijani",
    kaz: "kazakh", uzb: "uzbek", afr: "afrikaans", swa: "swahili", cat: "catalan", glg: "galician", baq: "basque", eus: "basque", epo: "esperanto" };
  var L2 = { en: "english", es: "spanish", pt: "portuguese", fr: "french", de: "german", it: "italian", ko: "korean", ja: "japanese", zh: "chinese", hi: "hindi", ta: "tamil", te: "telugu",
    ml: "malayalam", kn: "kannada", bn: "bengali", mr: "marathi", ur: "urdu", ar: "arabic", fa: "persian", he: "hebrew", tr: "turkish", id: "indonesian", ms: "malay", th: "thai", vi: "vietnamese",
    tl: "filipino", ru: "russian", uk: "ukrainian", pl: "polish", cs: "czech", sk: "slovak", hr: "croatian", sr: "serbian", bg: "bulgarian", ro: "romanian", hu: "hungarian", el: "greek", da: "danish",
    sv: "swedish", no: "norwegian", fi: "finnish", nl: "dutch" };
  var ALSO = { tagalog: "filipino", sinhalese: "sinhala", farsi: "persian", "farsi-persian": "persian", "brazilian-portuguese": "portuguese-br", "portuguese-brazilian": "portuguese-br", "portuguese-brazil": "portuguese-br",
    "chinese-traditional": "chinese-trad", "chinese-simplified": "chinese", "chinese-bg-code": "chinese", "spanish-latin-america": "spanish-la", "latin-american-spanish": "spanish-la", bangla: "bengali", "english-sdh": "english", "english-cc": "english" };
  var NICE = { "portuguese-br": "Portuguese (Brazil)", "chinese-trad": "Chinese (Traditional)", "chinese-bilingual": "Chinese + English", "spanish-la": "Spanish (Latin America)" };
  function canon(l) { l = String(l || "").toLowerCase().replace(/[()_,]+/g, " ").trim().replace(/[\s-]+/g, "-"); return ALSO[l] || L3[l] || L2[l] || l; }
  function nice(l) { return NICE[l] || String(l || "").split("-").map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(" "); }

  // ---------- reading a file (srt, vtt, ass) ----------
  function secs(s) { var m = /(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?/.exec(s); return m ? (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (m[4] ? +(m[4] + "00").slice(0, 3) / 1000 : 0) : null; }
  var ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", lrm: "\u200e", rlm: "\u200f", hellip: "\u2026", ndash: "\u2013", mdash: "\u2014", rsquo: "\u2019", lsquo: "\u2018", ldquo: "\u201c", rdquo: "\u201d" };
  function ent(m, e) { if (e.charAt(0) === "#") { var n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return n > 0 ? String.fromCodePoint(n) : ""; } catch (x) { return ""; } } var v = ENT[e.toLowerCase()]; return v == null ? m : v; }
  function tidy(t) {
    if (t.indexOf("{") >= 0) t = t.replace(/\{\\[^}]*\}/g, "").replace(/\{[a-z]:[^}]*\}/gi, "");
    if (t.indexOf("\\") >= 0) t = t.replace(/\\[Nn]/g, "\n").replace(/\\h/g, " ");
    if (t.indexOf("<") >= 0) t = t.replace(/<(?!\/?[ib]>)[^>]*>/gi, "");
    if (t.indexOf("&") >= 0) t = t.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, ent);
    return t.replace(/[\u200b\ufeff]/g, "").replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{2,}/g, "\n").trim();
  }
  // lines that advertise (anywhere), and credits of whoever made the file (only near its start and end)
  var AD = /\bwww\.|https?:\/\/|\w\.(?:com|net|org|xyz|lol|info)\b|opensubtitles|osdb\.link|subscene|addic7ed|podnapisi|\byify\b|\byts\b|rarbg|advertise your product|become (?:a )?vip member|remove all ads|free content/i;
  var CREDIT = /\b(?:subtitles?|subs?|captions?|sync(?:ed|hronized)?|corrected|corrections?|ripped|translated|translation|transcript|encoded|timed|resync(?:ed)?|edited)\b[^\n]{0,40}\b(?:by|from)\b|^\s*(?:subtitles?|captions?|sync|translation)\s*:/i;
  // Letters that were turned into bytes twice ("KjÃ¦r" for Kjær, "donâ€™t" for don't): put back, but only in a file that clearly is like that
  var W52 = "\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178";
  function unmix(t) {
    if (!/[\u00c2-\u00f4]/.test(t)) return t;
    var K = "[\u0080-\u00bf" + W52 + "]", P = /[^\u00bb\u201d\u201c\u2019\u2018\u2026\u2014\u2013\u2022]/,   // ("CAF\u00c9\u00bb" and "fianc\u00e9\u2026\u201d" are real: a letter, then only punctuation)
      Q = new RegExp("[\u00c2-\u00df]" + K + "|[\u00e0-\u00ef]" + K + K + "|[\u00f0-\u00f4]" + K + K + K, "g"), m = (t.match(Q) || []).filter(function (x) { return P.test(x.slice(1)); });
    if (!m.length) return t;
    var fix = t.replace(Q, function (x) {
      try { return decodeURIComponent(x.split("").map(function (c) { var i = W52.indexOf(c), b = i >= 0 ? 128 + i : c.charCodeAt(0); return "%" + b.toString(16); }).join("")); } catch (e) { return x; } });
    var before = (t.replace(new RegExp("[\u00c2-\u00f4]" + K + "+", "g"), "").match(/[\u00df-\u00ff]/g) || []).length;
    return m.length > before ? fix : t;   // (properly written accents outnumber the odd pairs: those pairs are real)
  }
  // a file's bytes as text. Older files use the alphabet of their language: lang (when known) says which
  var CHARSET = { korean: "euc-kr", japanese: "shift_jis", chinese: "gb18030", "chinese-bg-code": "gb18030", russian: "windows-1251", ukrainian: "windows-1251", bulgarian: "windows-1251", serbian: "windows-1250", arabic: "windows-1256", "farsi/persian": "windows-1256", persian: "windows-1256", farsi: "windows-1256", urdu: "windows-1256", greek: "windows-1253", turkish: "windows-1254", hebrew: "windows-1255", thai: "windows-874", vietnamese: "windows-1258", polish: "windows-1250", czech: "windows-1250", slovak: "windows-1250", hungarian: "windows-1250", romanian: "windows-1250", croatian: "windows-1250", slovenian: "windows-1250" };
  function chars(buf, lang) {
    var b = new Uint8Array(buf), le = b[0] === 255 && b[1] === 254, be = b[0] === 254 && b[1] === 255;
    try { if (le || be) return new TextDecoder(le ? "utf-16le" : "utf-16be").decode(b); } catch (e) {}
    try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch (e) {}
    try { return new TextDecoder(CHARSET[lang] || "windows-1252").decode(b); } catch (e) { return new TextDecoder("windows-1252").decode(b); }
  }
  function parse(txt) {
    txt = unmix(String(txt || ""));
    txt = String(txt || "").replace(/^\ufeff/, "").replace(/\r\n?/g, "\n"); var out = [], i;
    if (/^\s*\[Script Info\]/i.test(txt)) {
      var fmt = null; txt.split("\n").forEach(function (l) {
        if (/^Format:/i.test(l)) { var f = l.slice(7).split(",").map(function (s) { return s.trim().toLowerCase(); }); if (f.indexOf("text") >= 0) fmt = f; }
        else if (/^Dialogue:/i.test(l) && fmt) { var p = l.slice(9).split(","), raw = p.slice(fmt.length - 1).join(","), a = secs(p[fmt.indexOf("start")]), b = secs(p[fmt.indexOf("end")]);
          if (/\\p[1-9]/.test(raw)) return;   // a drawing, not words
          var t = tidy(raw); if (a != null && b != null && t) out.push({ a: a, b: b, t: t, top: /\\an[789]/.test(raw) || undefined }); } });
    } else {
      var B = txt.split(/\n[ \t]*\n/);
      for (i = 0; i < B.length; i++) {
        var L = B[i].split("\n"), k = 0; while (k < L.length && L[k].indexOf("-->") < 0) k++; if (k >= L.length) continue;
        if (k > 0 && /^ad[-_]/i.test(L[k - 1])) continue;
        var w = L[k].split("-->"), a1 = secs(w[0]), b1 = secs(w[1]); if (a1 == null || b1 == null) continue;
        var r = L.slice(k + 1).join("\n"), t1 = tidy(r); if (!t1) continue;
        out.push({ a: a1, b: b1, t: t1, top: /\\an[789]/.test(r) || /\bline:(?:[0-9]|1[0-9]|2[0-5])(?:\.\d+)?%/.test(w[1]) || undefined });
      }
    }
    out.sort(function (x, y) { return x.a - y.a || x.b - y.b; });
    var n = out.length; out = out.filter(function (c, x) { return c.b > c.a && !AD.test(c.t) && !((x < 6 || x > n - 7) && CREDIT.test(c.t)); });
    return smooth(out);
  }
  // no doubles, no one-frame blinks between two lines, and a very short line stays long enough to read
  function smooth(c) {
    var o = [], i, p;
    for (i = 0; i < c.length; i++) { p = o[o.length - 1];
      if (p && Math.abs(p.a - c[i].a) < 0.02 && Math.abs(p.b - c[i].b) < 0.02 && !p.top === !c[i].top) { if (p.t.indexOf(c[i].t) < 0) p.t += "\n" + c[i].t; continue; }
      if (c[i].b - c[i].a > 14) c[i].b = c[i].a + 14;
      o.push(c[i]); }
    for (i = 0; i < o.length; i++) { var nx = o[i + 1], gap = nx ? nx.a - o[i].b : 9;
      if (gap > 0 && gap < 0.13) o[i].b = nx.a;
      else if (gap >= 0.13 && o[i].b - o[i].a < 1.1) o[i].b = Math.min(o[i].a + 1.1, nx ? nx.a : 1e9); }
    return o;
  }
  // "[door opens]", "(SIGHS)", "MAN:" are for people who can't hear the film; hidden unless you want them
  function noSounds(c) {
    var o = []; c.forEach(function (x) { var t = x.t;
      if (/[\[(:]/.test(t)) { t = t.replace(/\[[^\]]*\]/g, "").replace(/\([A-Z][A-Z0-9 ,.'"\u2019&-]*\)/g, "").split("\n").map(function (l) {
          l = l.replace(/^((?:<i>)?\s*[-\u2013]?\s*)[A-Z][A-Z0-9 .'\u2019#&-]{1,26}:\s+/, "$1"); return /^\s*(?:<i>)?\s*[-\u2013]?\s*\([^()]*\)\s*(?:<\/i>)?\s*$/.test(l) ? "" : l; })
          .filter(function (l) { return l.replace(/<\/?[ib]>/g, "").replace(/[-\u2013\s:.\u266a#]/g, ""); }).join("\n").replace(/[ \t]{2,}/g, " ").trim(); }
      if (t) o.push(t === x.t ? x : { a: x.a, b: x.b, t: t, top: x.top }); }); return o;
  }

  // ---------- showing ----------
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function html(t) { var h = esc(t).replace(/&lt;(\/?)([ib])&gt;/gi, "<$1$2>").replace(/\n/g, "<br>");
    ["i", "b"].forEach(function (k) { var a = (h.match(new RegExp("<" + k + ">", "gi")) || []).length, b = (h.match(new RegExp("</" + k + ">", "gi")) || []).length; while (a-- > b) h += "</" + k + ">"; }); return h; }
  // the lines on screen at a moment, and when that next changes
  function at(c, t) {
    var lo = 0, hi = c.length; while (lo < hi) { var m = (lo + hi) >> 1; if (c[m].a <= t) lo = m + 1; else hi = m; }
    var next = lo < c.length ? c[lo].a : null, low = [], top = [], i;
    for (i = lo - 1; i >= 0 && i >= lo - 6; i--) if (c[i].b > t) { (c[i].top ? top : low).unshift(c[i].t); if (next == null || c[i].b < next) next = c[i].b; }
    return { t: low.slice(-3).join("\n"), top: top.slice(-2).join("\n"), next: next };
  }
  // draws each line at its own moment: sleeps until the next line starts or ends (at most 0.4 s, so a jump is noticed)
  // o = { now(): seconds or null, off(): seconds the lines are moved later, draw(htmlBelow, htmlTop) }
  function runner(o) {
    var c = null, tm = null, k0 = null;
    function step() { clearTimeout(tm); if (!c) return; var n = o.now(), w = 0.4, r = { t: "", top: "" };
      if (n != null && isFinite(n)) { var x = n - (o.off() || 0); r = at(c, x); if (r.next != null) w = Math.max(0.03, Math.min(w, r.next - x + 0.01)); }
      var k = r.t + "\u0001" + r.top; if (k !== k0) { k0 = k; o.draw(r.t ? html(r.t) : "", r.top ? html(r.top) : ""); }
      tm = setTimeout(step, w * 1000); }
    return { set: function (cues) { c = cues && cues.length ? cues : null; clearTimeout(tm); if (c) step(); else if (k0 !== null && k0 !== "\u0001") { k0 = "\u0001"; o.draw("", ""); } }, kick: function () { if (c) step(); }, stop: function () { c = null; clearTimeout(tm); k0 = null; o.draw("", ""); } };
  }

  // ---------- asking the two lists ----------
  function text(u, ms) { var c = new AbortController(), t = setTimeout(function () { c.abort(); }, ms);
    return fetch(u, { signal: c.signal }).then(function (r) { if (!r.ok) { var e = new Error("http " + r.status); e.code = r.status; throw e; } return r.text(); }).then(function (x) { clearTimeout(t); return x; }, function (e) { clearTimeout(t); throw e; }); }
  function kind(s) { s = String(s || "");
    return /\b(?:hd)?cam(?:rip)?\b|\bhd-?ts\b|telesync|\bts-?rip\b|\btelecine\b|scr\b|pre-?dvd/i.test(s) ? "cam" : /web|\b(?:nf|amzn|dsnp|hmax|atvp|hulu|viki|tving|wavve|iqiyi)\b/i.test(s) ? "web" : /blu-?ray|b[dr]-?rip|\bbd\b|remux/i.test(s) ? "bluray" : /dvd/i.test(s) ? "dvd" : /hdtv|hd-?rip|tv-?rip/i.test(s) ? "tv" : ""; }
  function wrongEp(rel, q) { if (!q.show) return false; var m = /s(\d{1,2})[ ._-]*e(\d{1,3})(?!\d)/i.exec(rel); return !!m && (+m[1] !== +q.s || +m[2] !== +q.e); }
  function osItems(j, q) { return ((j && j.subtitles) || []).map(function (x) { var rel = x.movieReleaseName || x.subtitleFileName || ""; return { src: "os", lang: canon(x.lang), url: x.url, rel: rel, kind: kind((x.releaseFormat || "") + " " + rel), fps: (x.fpsMilli || 0) / 1000 }; })
    .filter(function (x) { return x.url && !wrongEp(x.rel, q); }); }
  function rzItems(j) { return ((j && j.subtitles) || []).map(function (x) { return { src: "rz", lang: canon(x.lang), url: RZ + x.url, rel: "", kind: "" }; }); }
  var LIST = {};
  function keyOf(q) { return (q.imdb || "") + "|" + (q.tmdb || "") + (q.show ? "|" + q.s + "|" + q.e : ""); }
  // q = { imdb, tmdb, show, s, e } → every subtitle both lists have (a slow list adds its files when it answers)
  function list(q) {
    var k = keyOf(q), h = LIST[k]; if (h && Date.now() - h.at < h.ttl) return h.p;
    var l = [], left = 2, first = null, ks = Object.keys(LIST); if (ks.length > 3) delete LIST[ks[0]];   // (their loaded files go with them)
    h = LIST[k] = { at: Date.now(), ttl: 36e5 };
    h.p = new Promise(function (ok) {
      function got(items) { items.forEach(function (x) { l.push(x); }); left--; if (!left) { if (!l.length) h.ttl = 30000; ok(l); } else if (l.length && !first) first = setTimeout(function () { ok(l); }, 1800); }
      if (q.imdb) text(OS + (q.show ? "series/" + q.imdb + ":" + q.s + ":" + q.e : "movie/" + q.imdb) + ".json", 9000).then(function (x) { got(osItems(JSON.parse(x), q)); }).catch(function () { got([]); }); else got([]);
      if (q.tmdb) text(RZ + "/data/subs/" + (q.show ? "tv/" + q.tmdb + "/" + q.s + "/" + q.e : "movie/" + q.tmdb), 9000).then(function (x) { got(rzItems(JSON.parse(x))); }).catch(function () { got([]); }); else got([]);
    });
    return h.p;
  }
  function langs(l, first) { var n = {}; (l || []).forEach(function (x) { n[x.lang] = (n[x.lang] || 0) + 1; });
    return Object.keys(n).sort(function (a, b) { return (b === first) - (a === first) || (b === "english") - (a === "english") || nice(a).localeCompare(nice(b)); }); }

  // OpenSubtitles wants its files asked one after the other; the other list takes several at once
  var line = Promise.resolve();
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function load(it) {
    if (it.p) return it.p;
    function once(n) { return text(it.url, 11000).catch(function (e) { if (e.code === 429 && n < 2) return wait(1300 * (n + 1)).then(function () { return once(n + 1); }); throw e; }); }
    var raw = it.src === "os" ? (line = line.then(function () { return once(0); }, function () { return once(0); })) : once(0);
    return it.p = raw.then(function (x) { return parse(x); }).catch(function () { it.p = null; return []; });
  }

  // ---------- choosing ----------
  // the share of lines that start at the same moment in both files (only where both have lines): ~1 for the same timing, ~0.3 by chance
  function same(x, y) {
    var from = Math.max(x[0].a, y[0].a) - 0.5, to = Math.min(x[x.length - 1].a, y[y.length - 1].a) + 0.5, i = 0, j = 0, hit = 0, nx = 0, ny = 0;
    for (i = 0; i < x.length; i++) if (x[i].a >= from && x[i].a <= to) nx++; for (j = 0; j < y.length; j++) if (y[j].a >= from && y[j].a <= to) ny++;
    if (Math.min(nx, ny) < 12) return 0; i = j = 0;
    while (i < x.length && j < y.length) { var d = x[i].a - y[j].a; if (d <= 0.45 && d >= -0.45) { hit++; i++; j++; } else if (d > 0) j++; else i++; }
    return hit / Math.min(nx, ny);
  }
  var WEIGHT = { web: 2, bluray: 2, dvd: 1.2, tv: 1, "": 1, cam: 0.1 };
  function tags(s) { return String(s || "").toLowerCase().replace(/\.(mkv|mp4|avi|srt)$/, "").split(/[^a-z0-9]+/).filter(function (x) { return x.length > 2 && !/^(the|and|19\d\d|20\d\d|x26[45]|h26[45]|1080p|720p|2160p|480p|aac|ac3|ddp?5?|dts)$/.test(x); }); }
  function alike(it, file) { if (!file || !it.rel) return 0; var f = tags(file), r = tags(it.rel), g = r[r.length - 1], k = kind(file), s = 0; if (k && it.kind === k) s += 2.5; if (g && f.indexOf(g) >= 0) s += 3; return s; }
  function fits(c, dur) { return !dur || !c.length || c[c.length - 1].b <= dur + 4; }
  function shouts(c) { var u = 0, n = 0; for (var i = 0; i < c.length; i += 7) { var t = c[i].t.replace(/<[^>]*>/g, ""); if (/[a-z]/i.test(t)) { n++; if (t === t.toUpperCase()) u++; } } return n ? u / n : 0; }
  function sounds(c) { var u = 0; for (var i = 0; i < c.length; i += 5) if (/^[-\s]*[\[(]/.test(c[i].t)) u++; return u / Math.max(1, c.length / 5); }
  // the files of one language → groups of equal timing, best first: [{ cues, item, n, w, kind }]
  function groups(got, o) {
    o = o || {}; var G = [];
    got.forEach(function (x) { if (x.cues.length < 12) return;
      for (var i = 0; i < G.length; i++) if (same(G[i].m[0].cues, x.cues) >= 0.6) { G[i].m.push(x); return; } G.push({ m: [x] }); });
    G.forEach(function (g) { var seen = {}, sizes = g.m.map(function (x) { return x.cues.length; }).sort(function (a, b) { return a - b; }), mid = sizes[sizes.length >> 1], big = sizes[sizes.length - 1], start = Math.min.apply(null, g.m.map(function (x) { return x.cues[0].a; }));
      g.w = 0; g.fit = false; g.n = g.m.length;
      g.m.forEach(function (x) { var c = x.cues, k = c.length + "|" + Math.round(c[0].a), dup = seen[k]; seen[k] = 1; g.w += (WEIGHT[x.item.kind] || 1) * (dup ? 0.4 : 1) + alike(x.item, o.file); if (fits(c, o.dur)) g.fit = true;
        x.q = Math.min(c.length, mid * 1.15) / mid * 10 + (c.length < big * 0.8 ? -4 : 0) + (c[0].a > start + 200 ? -8 : 0) + (x.item.src === "os" ? 0.6 : 0) + (WEIGHT[x.item.kind] || 1) * 0.3 - shouts(c) * 5 - sounds(c) * 2 + alike(x.item, o.file) * 0.3 + (fits(c, o.dur) ? 0 : -6); });
      g.m.sort(function (a, b) { return b.q - a.q; }); g.cues = g.m[0].cues; g.item = g.m[0].item;
      g.kind = g.m.map(function (x) { return x.item.kind; }).filter(function (k) { return k; }).sort(function (a, b) { return (WEIGHT[b] || 0) - (WEIGHT[a] || 0); })[0] || "";
      if (o.lean && g.m.some(function (x) { return x.item.kind === o.lean; })) g.w += o.sure ? 4 : 1;
      if (big < 40) g.w -= 3;                                     // a handful of lines (songs, signs) is not the film's subtitles
      if (o.dur && g.cues[g.cues.length - 1].b < o.dur * 0.55) g.w -= 3;   // half a film
      if (!g.fit) g.w -= 100; });
    var most = Math.max.apply(null, G.map(function (g) { return g.cues.length; }).concat(0));
    G.forEach(function (g) { if (g.cues.length < most * 0.45) g.w -= 3; });
    got.forEach(function (x) { if (!G.some(function (g) { return g.item === x.item; })) x.item.p = null; });   // only the chosen file of each group stays in memory
    G.forEach(function (g) { g.m = null; });
    return G.sort(function (a, b) { return b.w - a.w; });
  }
  // which files to try: the good copies first, of different kinds, a few from each list
  function tries(l, lang, file) {
    var os = l.filter(function (x) { return x.lang === lang && x.src === "os"; }), rz = l.filter(function (x) { return x.lang === lang && x.src === "rz"; }), by = {};
    os = os.map(function (x, i) { return { x: x, s: (WEIGHT[x.kind] || 1) * 2 + alike(x, file) * 2 - i * 0.03 }; }).sort(function (a, b) { return b.s - a.s; })
      .filter(function (y) { var k = y.x.kind + "|" + Math.round(y.x.fps); by[k] = (by[k] || 0) + 1; return by[k] <= 2; }).map(function (y) { return y.x; });
    return { os: os.slice(0, rz.length > 3 ? 3 : 5), rz: rz.slice(0, 5) };
  }
  // the subtitles for this video. o = { file: the video's file name, dur(): its length or 0, ref: lines known to fit it,
  // lean: "web" / "bluray", the kind of copy it probably is (sure: you chose that timing before),
  // early(result): called once with a first good file while the rest is still being compared, stale(): true = stop }
  // → { cues, item, groups, off, scale } or null when there are none
  function best(l, lang, o) {
    o = o || {}; var T = tries(l, lang, o.file), all = T.os.concat(T.rz), got = [], told = false, dur = function () { return o.dur ? o.dur() || 0 : 0; };
    if (!all.length) return Promise.resolve(null);
    function one(it) { return load(it).then(function (c) { if (o.stale && o.stale()) return; if (c.length) got.push({ item: it, cues: c });
      if (!told && o.early && c.length > 60 && it.kind !== "cam" && fits(c, dur()) && c[0].a < 900 && (it.src === "os" || !T.os.length)) { told = true; o.early({ cues: c, item: it, groups: null, off: 0, scale: 1 }); } }); }
    return Promise.all(all.map(one)).then(function () {
      if (o.stale && o.stale() || !got.length) return null;
      var G = groups(got, { file: o.file, dur: dur(), lean: o.lean, sure: o.sure }); if (!G.length) { var f = got.sort(function (a, b) { return b.cues.length - a.cues.length; })[0]; return { cues: f.cues, item: f.item, groups: [], off: 0, scale: 1 }; }
      var r = { cues: G[0].cues, item: G[0].item, groups: G, gi: 0, off: 0, scale: 1 };
      return o.ref && o.ref.length > 30 ? match(r, o.ref) : r; });
  }
  // the length of the video became known after choosing: a group that runs past its end can't be right
  function refit(r, dur) { if (!r || !r.groups || !r.groups.length || !dur || fits(r.cues, dur)) return null;
    for (var i = 0; i < r.groups.length; i++) { var g = r.groups[i]; if (fits(g.cues, dur) && g.cues[g.cues.length - 1].b > dur * 0.55) return { cues: g.cues, item: g.item, groups: r.groups, gi: i, off: 0, scale: 1 }; }
    var last = r.cues[r.cues.length - 1].b, s = 23.976 / 25; if (last * s <= dur + 4 && last * s > dur * 0.75) return { cues: move(r.cues, s, 0), item: r.item, groups: r.groups, gi: r.gi, off: 0, scale: s };   // the same film, played a little faster (25 pictures a second)
    return null; }

  // ---------- matching the timing to a reference ----------
  function move(c, scale, off) { return c.map(function (x) { return { a: x.a * scale + off, b: x.b * scale + off, t: x.t, top: x.top }; }); }
  function near(R, x) { var lo = 0, hi = R.length - 1; while (lo < hi) { var m = (lo + hi) >> 1; if (R[m] < x) lo = m + 1; else hi = m; } return lo > 0 && x - R[lo - 1] < R[lo] - x ? R[lo - 1] : R[lo]; }
  function share(R, C, s, d) { var h = 0; for (var i = 0; i < C.length; i++) if (Math.abs(near(R, C[i] * s + d) - (C[i] * s + d)) <= 0.35) h++; return h / Math.min(R.length, C.length); }
  var SCALES = [1, 24 / 23.976, 23.976 / 24, 25 / 23.976, 23.976 / 25, 25 / 24, 24 / 25];
  function align(ref, cues, max) {
    var R = Float64Array.from(ref, function (c) { return c.a; }), C = Float64Array.from(cues, function (c) { return c.a; }), M = max || 240, BIN = 0.2, N = Math.ceil(M / BIN) * 2 + 3, H = N >> 1, best = { scale: 1, off: 0, score: 0 }, si, i, j;
    if (R.length < 15 || C.length < 15) return null; R.sort(); C.sort();
    for (si = 0; si < SCALES.length; si++) { var s = SCALES[si], v = new Uint16Array(N), lo = 0;
      for (i = 0; i < C.length; i++) { var c = C[i] * s; while (lo < R.length && R[lo] < c - M) lo++; for (j = lo; j < R.length && R[j] <= c + M; j++) v[Math.round((R[j] - c) / BIN) + H]++; }
      for (var p = 0; p < 3; p++) { var bi = 0, bv = -1; for (i = 1; i < N - 1; i++) { var w = v[i - 1] + v[i] + v[i + 1]; if (w > bv) { bv = w; bi = i; } }
        var d = (bi - H) * BIN; for (var it = 0; it < 2; it++) { var sum = 0, n = 0; for (i = 0; i < C.length; i++) { var x = C[i] * s + d, r = near(R, x); if (Math.abs(r - x) <= 0.5) { sum += r - x; n++; } } if (n) d += sum / n; }
        var sc = share(R, C, s, d); if (sc > best.score + 0.01) best = { scale: s, off: d, score: sc }; v[bi - 1] = v[bi] = v[bi + 1] = 0; }
      if (best.score > 0.8) break; }
    best.sure = best.score - (share(R, C, best.scale, best.off - 37.3) + share(R, C, best.scale, best.off + 53.1) + share(R, C, best.scale, best.off + 91.7)) / 3;
    best.off = Math.round(best.off * 1000) / 1000; return best;
  }
  // how much later the second file's lines come (same film, same speed), or null when they don't line up
  function shift(x, y) { var M = 150, BIN = 0.25, N = M / BIN * 2 + 3, H = N >> 1, v = new Uint16Array(N), lo = 0, i, j, bi = 0, bv = 0, n = Math.min(x.length, y.length);
    for (i = 0; i < y.length; i++) { while (lo < x.length && x[lo].a < y[i].a - M) lo++; for (j = lo; j < x.length && x[j].a <= y[i].a + M; j++) v[Math.round((y[i].a - x[j].a) / BIN) + H]++; }
    for (i = 1; i < N - 1; i++) { var w = v[i - 1] + v[i] + v[i + 1]; if (w > bv) { bv = w; bi = i; } }
    return n && bv / n > 0.45 ? (bi - H) * BIN : null; }
  function match(r, ref) {   // the first group that clearly follows the reference, moved onto it
    for (var i = 0; i < Math.min(4, r.groups.length); i++) { var g = r.groups[i], a = align(ref, g.cues); if (a && a.sure >= 0.3) return { cues: a.scale === 1 && Math.abs(a.off) < 0.12 ? g.cues : move(g.cues, a.scale, a.off), item: g.item, groups: r.groups, gi: i, off: a.off, scale: a.scale, matched: true }; }
    return r; }

  // ---------- when subtitles start by themselves ----------
  // Automatic: on for films and series from outside the English-speaking countries. A choice for one title is kept for it,
  // and two titles in a row from a country with the same choice become the start for that country (turn them off for two
  // Hindi films and Hindi films start without). Settings can also say Always or Never.
  var KEY = "vesper.subs", ENC = { US: 1, GB: 1, CA: 1, AU: 1, IE: 1, NZ: 1 }, MEM = null;
  function mem() { if (MEM) return MEM; try { MEM = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { MEM = {}; } if (!MEM.t) MEM.t = {}; if (!MEM.g) MEM.g = {}; return MEM; }
  function keep() { var m = mem(), k = Object.keys(m.t); while (k.length > 400) delete m.t[k.shift()]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  function foreign(cc) { return !!(cc && cc.length) && !cc.some(function (x) { return ENC[x]; }); }
  function group(cc) { return foreign(cc) ? cc[0] : "EN"; }
  var pref = { lang: function (l) { var m = mem(); if (l) { m.lang = l; keep(); } return m.lang || "english"; }, mode: function (v) { var m = mem(); if (v) { m.mode = v; keep(); } return m.mode || "auto"; }, sounds: function (v) { var m = mem(); if (v != null) { m.snd = v ? 1 : 0; keep(); } return !!m.snd; } };
  // which language this title should start with ("" = none). id: anything that stays the same for the title
  function start(id, cc) { var m = mem(), own = m.t[id]; if (own) return own === "off" ? "" : own; if (m.mode === "never") return ""; if (m.mode === "always") return pref.lang();
    var g = m.g[group(cc)]; if (g && g.n >= 2) return g.v === "off" ? "" : pref.lang(); return foreign(cc) ? pref.lang() : ""; }
  function chose(id, cc, lang) { var m = mem(), v = lang ? "on" : "off", k = group(cc), g = m.g[k]; delete m.t[id]; m.t[id] = lang || "off";
    if (!g || g.v !== v) m.g[k] = { v: v, n: 1, id: id }; else if (g.id !== id) { g.n++; g.id = id; }
    if (lang) m.lang = lang; keep(); }
  // how far you moved the lines, per title and per player it streams from (another server starts from the title's last value),
  // and which kind of timing you picked for it
  function offset(id, where, v) { var m = mem(), o = m.o || (m.o = {}), k = id + "|" + (where || "");
    if (v == null) return +(o[k] != null ? o[k] : o[id]) || 0;
    v = Math.round(v * 100) / 100; delete o[k]; delete o[id]; o[k] = v; o[id] = v; var ks = Object.keys(o); while (ks.length > 240) delete o[ks.shift()]; keep(); return v; }
  function copy(id, v) { var m = mem(), o = m.k || (m.k = {}); if (v != null) { delete o[id]; if (v) o[id] = v; var ks = Object.keys(o); while (ks.length > 120) delete o[ks.shift()]; keep(); } return o[id] || ""; }

  window.SubFind = { list: list, langs: langs, load: load, best: best, refit: refit, groups: groups, align: align, shift: shift, match: match, move: move, parse: parse, noSounds: noSounds, at: at, html: html, runner: runner,
    unmix: unmix, chars: chars, canon: canon, nice: nice, foreign: foreign, start: start, chose: chose, offset: offset, copy: copy, pref: pref, same: same };
})();
