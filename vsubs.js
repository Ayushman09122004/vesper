/* Vesper subtitles — the finder from PerfectSubs, in the page. window.VSUB
   - reads srt / vtt / ass / ttml / sami, and zip packs (picks the right episode's file)
   - finds subtitles online through the Vesper helper / laptop app (SubDL, OpenSubtitles, Wyzie with YOUR keys, kept
     there — the website never stores them) by IMDb id (+ season / episode)
   - syncs them to this exact video: compares cue timing with a reference track (any language — timing follows speech)
     and finds the offset and the frame-rate stretch (23.976 / 24 / 25 / 29.97), so a wrong episode or a different cut
     is never loaded by itself
   - Chrome's on-device translator as the fallback (translates a reference track into your language)
   Cues: [{start, end, text}] in seconds. */
(function () {
  // ---------- reading files ----------
  function toSeconds(str) {
    var m = String(str || "").trim().match(/(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[,.](\d{1,3}))?/);
    if (!m) return null;
    return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (m[4] ? +(m[4] + "00").slice(0, 3) / 1000 : 0);
  }
  function cleanText(t) { return t.replace(/\{\\[^}]*\}/g, "").replace(/\\N/gi, "\n").replace(/<(?!\/?[ibu]>)[^>]*>/gi, "").trim(); }
  function junk(t) { return /^(subtitles?|synced|sync|downloaded|ripped|corrected|translated)\b.*\b(by|from)\b|www\.|https?:|opensubtitles|subscene|yify|addic7ed|\.(com|net|org|xyz|lol)\b/i.test(t); }
  function parseSrtVtt(raw) {
    var cues = [];
    raw.split(/\n\s*\n/).forEach(function (block) {
      var lines = block.split("\n"), i = lines.findIndex(function (l) { return l.indexOf("-->") >= 0; }); if (i < 0) return;
      var p = lines[i].split("-->"), a = toSeconds(p[0]), b = toSeconds(p[1]), rawT = lines.slice(i + 1).join("\n"), text = cleanText(rawT);
      if (a != null && b != null && text && !junk(text)) cues.push({ start: a, end: b, text: text, top: /\\an8/.test(rawT) || undefined });
    });
    return cues;
  }
  function parseAss(raw) {
    var cues = [], format = null;
    raw.split("\n").forEach(function (line) {
      if (/^Format:/i.test(line) && !format) { var f = line.slice(7).split(",").map(function (s) { return s.trim().toLowerCase(); }); if (f.indexOf("text") >= 0) format = f; }
      else if (/^Dialogue:/i.test(line) && format) {
        var parts = line.slice(9).split(","), text = cleanText(parts.slice(format.length - 1).join(",")),
          a = toSeconds(parts[format.indexOf("start")]), b = toSeconds(parts[format.indexOf("end")]);
        if (a != null && b != null && text) cues.push({ start: a, end: b, text: text });
      }
    });
    return cues;
  }
  function ent(s) {
    return s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, function (m, e) {
      var n = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }[e.toLowerCase()]; if (n) return n;
      return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    });
  }
  function parseTtml(raw) {
    var tick = +((raw.match(/tickRate="(\d+)"/) || [])[1] || 10000000);
    function time(v) {
      if (!v) return null; if (/^\d+t$/.test(v)) return +v.slice(0, -1) / tick; if (/^[\d.]+s$/.test(v)) return +v.slice(0, -1); if (/^[\d.]+ms$/.test(v)) return +v.slice(0, -2) / 1000;
      var m = v.match(/^(\d+):(\d+):(\d+)(?:[.:](\d+))?$/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + (m[4] ? +("0." + m[4]) : 0) : null;
    }
    var cues = [], re = /<p\b([^>]*)>([\s\S]*?)<\/p>/g, m;
    while ((m = re.exec(raw))) {
      var a = time((m[1].match(/\bbegin="([^"]+)"/) || [])[1]), b = time((m[1].match(/\bend="([^"]+)"/) || [])[1]);
      var text = ent(m[2].replace(/<span[^>]*ruby="text"[^>]*>[\s\S]*?<\/span>/g, "").replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, "")).replace(/[ \t]+\n/g, "\n").trim();
      if (a != null && b != null && text) cues.push({ start: a, end: b, text: text });
    }
    return cues;
  }
  function parseSami(raw, lang) {
    var by = {}, re = /<sync\s+start\s*=\s*["']?(\d+)[^>]*>([\s\S]*?)(?=<sync\s|<\/body|$)/gi, m;
    while ((m = re.exec(raw))) {
      var t = +m[1] / 1000, parts = m[2].split(/<p\b/i).slice(1); if (!parts.length) parts.push(">" + m[2]);
      parts.forEach(function (p) {
        var cls = ((p.match(/^[^>]*class\s*=\s*["']?([\w-]+)/i) || [])[1] || "").toUpperCase();
        var text = ent(p.replace(/^[^>]*>/, "").replace(/<br\s*\/?>/gi, "\n").replace(/<(?!\/?[ibu]>)[^>]*>/gi, "")).replace(/ /g, " ").replace(/[ \t]+\n/g, "\n").trim();
        (by[cls] = by[cls] || []).push({ t: t, text: text });
      });
    }
    var classes = Object.keys(by); if (!classes.length) return [];
    var want = String(lang || "en").slice(0, 2).toUpperCase(), alias = { KO: "KR", JA: "JP", ZH: "CN" }[want];
    var cls = classes.filter(function (c) { return c.indexOf(want) === 0 || (alias && c.indexOf(alias) === 0); })[0] ||
      classes.sort(function (a, b) { return by[b].filter(function (x) { return x.text; }).length - by[a].filter(function (x) { return x.text; }).length; })[0];
    var ev = by[cls].sort(function (a, b) { return a.t - b.t; }), cues = [];
    ev.forEach(function (e, i) { if (!e.text) return; var end = ev[i + 1] ? ev[i + 1].t : e.t + 4; cues.push({ start: e.t, end: Math.min(end, e.t + 10), text: e.text }); });
    return cues;
  }
  function parse(raw, lang) {
    raw = String(raw || "").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
    var cues;
    if (/<sami[\s>]/i.test(raw.slice(0, 500)) || /<sync\s+start/i.test(raw.slice(0, 5000))) cues = parseSami(raw, lang);
    else if (/<tt[\s>]/.test(raw.slice(0, 2000))) cues = parseTtml(raw);
    else if (/^\[Script Info\]/im.test(raw)) cues = parseAss(raw);
    else cues = parseSrtVtt(raw);
    return cues.sort(function (x, y) { return x.start - y.start; });
  }
  function decodeText(buf, lang) {
    if (window.SubFind && SubFind.chars) return SubFind.unmix(SubFind.chars(buf, lang));
    var b = new Uint8Array(buf);
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch (e) { return new TextDecoder("windows-1252").decode(b); }
  }
  function isZip(buf) { var b = new Uint8Array(buf, 0, 4); return b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04; }
  function inflateRaw(data) { return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(); }
  var SUB_EXT = /\.(srt|vtt|ass|ssa|smi|sami)$/i;
  async function unzip(buf) {
    var view = new DataView(buf), eocd = -1, i;
    for (i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("Not a valid zip file");
    var count = view.getUint16(eocd + 10, true), p = view.getUint32(eocd + 16, true), out = [];
    for (var n = 0; n < count; n++) {
      if (view.getUint32(p, true) !== 0x02014b50) break;
      var method = view.getUint16(p + 10, true), comp = view.getUint32(p + 20, true), nl = view.getUint16(p + 28, true), xl = view.getUint16(p + 30, true), cl = view.getUint16(p + 32, true),
        local = view.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
      p += 46 + nl + xl + cl;
      if (!SUB_EXT.test(name)) continue;
      var start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true), raw = buf.slice(start, start + comp);
      if (method === 0) out.push({ name: name, data: raw }); else if (method === 8) out.push({ name: name, data: await inflateRaw(raw) });
    }
    return out;
  }
  function parseSE(name) {
    var n = String(name || ""), m = n.match(/s(\d{1,2})[ ._-]*e(\d{1,3})(?!\d)/i) || n.match(/(?<!\d)(\d{1,2})x(\d{2,3})(?!\d)/i);
    if (m) return { season: +m[1], episode: +m[2] };
    m = n.match(/\bs(\d{1,2})\b|season[ ._-]*(\d{1,2})\b/i);
    return m ? { season: +(m[1] || m[2]), episode: null } : { season: null, episode: null };
  }
  function pickEpisode(files, season, episode) {
    if (!episode) return { file: files[0], match: "single" };
    var e = +episode, s = +(season || 1), nm = function (f) { return f.name.split("/").pop(); };
    var strict = new RegExp("(?:s0*" + s + "[ ._-]*e0*" + e + "(?!\\d))|(?:(?<!\\d)0*" + s + "x0*" + e + "(?!\\d))", "i");
    var loose = new RegExp("(?:\\b(?:e|ep|episode)[ ._-]*0*" + e + "(?!\\d))|(?:(?<![\\dx])0*" + e + "(?![\\dx]))", "i"), other = /s\d+[ ._-]*e\d+|\d+x\d+/i;
    var f = files.filter(function (x) { return strict.test(nm(x)); })[0]; if (f) return { file: f, match: "strict" };
    if (files.length === 1) { var se = parseSE(nm(files[0])); var wrong = (se.episode != null && se.episode !== e) || (se.season != null && se.season !== s); return { file: files[0], match: wrong ? "none" : "single" }; }
    f = files.filter(function (x) { return !other.test(nm(x)) && loose.test(nm(x)); })[0];
    return f ? { file: f, match: "loose" } : { file: null, match: "none" };
  }
  // any buffer (zip or plain) → { text, file, match, others:[{name,text}] }
  async function fromBuffer(buf, season, episode) {
    if (!isZip(buf)) return { text: decodeText(buf), file: null, match: "single", others: [] };
    var files = await unzip(buf); if (!files.length) throw new Error("No subtitle file inside the zip");
    var pk = pickEpisode(files, season, episode);
    var others = episode ? files.filter(function (f) { return f !== pk.file; }).slice(0, 40).map(function (f) { return { name: f.name, text: decodeText(f.data) }; }) : [];
    return { text: pk.file ? decodeText(pk.file.data) : null, file: pk.file && pk.file.name, match: pk.match, others: others };
  }

  // ---------- timing: offset + frame-rate stretch against a reference track ----------
  var SCALES = [1, 25 / 23.976, 23.976 / 25, 24 / 23.976, 23.976 / 24, 25 / 24, 24 / 25, 30 / 29.97, 29.97 / 30];
  var GOOD = 0.3;   // right episode ≈ 0.55–0.7 above chance, wrong episodes of the same show ≤ 0.16
  function nearest(sorted, x) {
    var lo = 0, hi = sorted.length - 1; while (lo < hi) { var mid = (lo + hi) >> 1; if (sorted[mid] < x) lo = mid + 1; else hi = mid; }
    var d = Math.abs(sorted[lo] - x); if (lo > 0) d = Math.min(d, Math.abs(sorted[lo - 1] - x)); return d;
  }
  function matchScore(R, C, scale, offset, tol) { tol = tol || 0.35; var hit = 0; C.forEach(function (c) { if (nearest(R, c * scale + offset) <= tol) hit++; }); return hit / Math.min(R.length, C.length); }
  function align(refCues, candCues, maxShift) {
    maxShift = maxShift || 600;
    var R = refCues.map(function (c) { return c.start; }).sort(function (a, b) { return a - b; }), C = candCues.map(function (c) { return c.start; }).sort(function (a, b) { return a - b; });
    if (R.length < 15 || C.length < 15) return null;
    var BIN = 0.2, best = { scale: 1, offset: 0, score: 0 };
    SCALES.forEach(function (scale) {
      var bins = new Map(), lo = 0;
      C.forEach(function (c0) { var c = c0 * scale; while (lo < R.length && R[lo] < c - maxShift) lo++; for (var j = lo; j < R.length && R[j] <= c + maxShift; j++) { var b = Math.round((R[j] - c) / BIN); bins.set(b, (bins.get(b) || 0) + 1); } });
      var peaks = Array.from(bins.entries()).map(function (x) { return [x[0], x[1] + (bins.get(x[0] - 1) || 0) + (bins.get(x[0] + 1) || 0)]; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 5);
      peaks.forEach(function (pk) {
        var offset = pk[0] * BIN;
        for (var it = 0; it < 2; it++) {
          var sum = 0, n = 0;
          C.forEach(function (c0) { var x = c0 * scale + offset, lo2 = 0, hi2 = R.length - 1; while (lo2 < hi2) { var mid = (lo2 + hi2) >> 1; if (R[mid] < x) lo2 = mid + 1; else hi2 = mid; }
            var r = R[lo2]; if (lo2 > 0 && Math.abs(R[lo2 - 1] - x) < Math.abs(r - x)) r = R[lo2 - 1]; if (Math.abs(r - x) <= 0.5) { sum += r - x; n++; } });
          if (n) offset += sum / n;
        }
        var score = matchScore(R, C, scale, offset); if (score > best.score) best = { scale: scale, offset: offset, score: score };
      });
    });
    var chance = [-37.3, 53.1, 91.7].map(function (d) { return matchScore(R, C, best.scale, best.offset + d); }).reduce(function (a, b) { return a + b; }) / 3;
    best.chance = chance; best.confidence = best.score - chance; best.offset = Math.round(best.offset * 1000) / 1000;
    return best;
  }
  function apply(cues, scale, offset) { scale = scale || 1; offset = offset || 0; if (scale === 1 && !offset) return cues;
    return cues.map(function (c) { return { start: c.start * scale + offset, end: c.end * scale + offset, text: c.text, top: c.top }; }); }
  function lengthFits(cues, dur) { if (!dur || !cues.length) return true; var last = cues[cues.length - 1].end; return last < dur + 120 && last > dur * 0.6; }

  // ---------- finding ----------
  function helper() { var p = window.VesperPass; return p && p.subs && (p.caps || []).indexOf("subs") >= 0 ? p : null; }
  function b64buf(s) { var bin = atob(s), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b.buffer; }
  async function status() { var h = helper(); if (!h) return null; try { return await h.subs({ act: "status" }); } catch (e) { return null; } }
  async function setKeys(k) { var h = helper(); if (!h) return null; return h.subs({ act: "setKeys", keys: k }); }
  async function search(q) {
    var h = helper(); if (!h) throw new Error("Subtitle search needs the Vesper helper or the laptop app");
    var r = await h.subs({ act: "search", q: q }); if (!r) throw new Error("No answer from the helper"); if (r.error) throw new Error(r.error);
    return r;
  }
  async function download(item, q) {
    var r = await helper().subs({ act: "download", item: item }); if (!r || r.error || !r.b64) throw new Error((r && r.error) || "Download failed");
    return fromBuffer(b64buf(r.b64), q.season, q.episode);
  }
  // the best subtitle for this exact video. q = {title, year, imdb, season, episode, isShow, lang}
  // o = { ref: reference cues (any language), dur: video length, onStatus(text), stale(): true when no longer wanted }
  async function find(q, o) {
    o = o || {}; var say = o.onStatus || function () {}, stale = o.stale || function () { return false; };
    say("Searching SubDL, OpenSubtitles and Wyzie…");
    var r = await search(q); if (stale()) return null;
    if ((r.errors || []).indexOf("nokeys") >= 0) return { nokeys: true };
    var results = r.results || [];
    if (!results.length) return { none: true, results: [], why: (r.errors || [])[0] || "" };
    function pick(n) { return results.filter(function (x) { return !x.machine; }).slice(0, n); }
    async function evalOne(item) {
      try {
        var got = await download(item, q), cues = got.text ? parse(got.text, q.lang) : [], a = o.ref && cues.length ? align(o.ref, cues) : null, file = got.file;
        if (o.ref && got.others && got.others.length && !(a && a.confidence >= GOOD)) {   // a season pack: let timing find this episode's file
          for (var i = 0; i < got.others.length; i++) { var c2 = parse(got.others[i].text, q.lang), a2 = align(o.ref, c2); if (a2 && a2.confidence >= GOOD && (!a || a2.confidence > a.confidence)) { a = a2; cues = c2; file = got.others[i].name; got.match = "timing"; } }
        }
        return { item: item, cues: cues, align: a, match: got.match, file: file };
      } catch (e) { return { item: item, error: String(e.message || e) }; }
    }
    if (!o.ref) {   // nothing to compare timing with: the best-ranked file that is clearly this episode and fits the length
      var cs = pick(6);
      for (var i = 0; i < cs.length; i++) {
        say("Checking " + (i + 1) + "/" + cs.length + "…");
        var g = await evalOne(cs[i]); if (stale()) return null;
        if (g.error || !g.cues || !g.cues.length) continue;
        if (q.episode && ["strict", "single"].indexOf(g.match) < 0) continue;
        if (!lengthFits(g.cues, o.dur)) continue;
        return { cues: g.cues, name: g.item.release, source: g.item.source, offset: 0, scale: 1, synced: false, results: results };
      }
      return { none: true, results: results, why: "None of the top results is clearly for this " + (q.episode ? "episode" : "film") + " — pick one from the list." };
    }
    var cands = pick(12), tested = [];
    for (var k = 0; k < cands.length; k += 3) {
      var batch = await Promise.all(cands.slice(k, k + 3).map(evalOne)); if (stale()) return null;
      tested = tested.concat(batch); say("Testing timing against this video… " + tested.length + "/" + cands.length);
      if (tested.some(function (t) { return t.align && t.align.score >= 0.75 && t.align.confidence >= 0.45; })) break;
      if (tested.length >= 6 && tested.some(function (t) { return t.align && t.align.confidence >= GOOD; })) break;
    }
    var ok = tested.filter(function (t) { return t.align && t.align.confidence >= GOOD; }).sort(function (a, b) { return b.align.score - a.align.score || b.item.score - a.item.score; });
    if (ok.length) { var b = ok[0]; return { cues: b.cues, name: b.item.release, source: b.item.source, offset: b.align.offset, scale: b.align.scale, synced: true, score: b.align.score, results: results }; }
    return { none: true, results: results, why: tested.some(function (t) { return t.cues && t.cues.length; }) ? "None of the " + tested.length + " subtitles found online match this video’s timing." : ((tested.filter(function (t) { return t.error; })[0] || {}).error || "Downloads failed.") };
  }
  // one chosen from the list (synced against the reference when there is one)
  async function load(item, q, o) {
    o = o || {}; var got = await download(item, q), cues = got.text ? parse(got.text, q.lang) : [], a = o.ref && cues.length ? align(o.ref, cues) : null;
    if (o.ref && got.others && got.others.length && !(a && a.confidence >= GOOD)) got.others.forEach(function (f) { var c2 = parse(f.text, q.lang), a2 = align(o.ref, c2); if (a2 && a2.confidence >= GOOD && (!a || a2.confidence > a.confidence)) { a = a2; cues = c2; } });
    if (!cues.length) throw new Error(got.match === "none" ? "This pack has no file for this episode" : "This subtitle file is empty");
    var good = a && a.confidence >= GOOD;
    return { cues: cues, name: item.release, source: item.source, offset: good ? a.offset : 0, scale: good ? a.scale : 1, synced: !!good };
  }
  // re-sync what's showing against the reference
  function resync(cues, ref) { var a = ref && align(ref, cues); return a && a.confidence >= GOOD ? a : null; }

  // ---------- Chrome's on-device translator ----------
  function canTranslate() { return "Translator" in window; }
  async function translate(cues, from, to, onProgress, stale) {
    if (!canTranslate()) throw new Error("This browser has no built-in translator (Chrome 138 or newer).");
    var opts = { sourceLanguage: String(from).slice(0, 2), targetLanguage: String(to).slice(0, 2) };
    var av = await window.Translator.availability(opts); if (av === "unavailable") throw new Error("Chrome can’t translate " + from + " → " + to + " on this device.");
    var tr = await window.Translator.create(Object.assign({ monitor: function (m) { m.addEventListener("downloadprogress", function (e) { if (onProgress) onProgress(-1, e.loaded); }); } }, opts));
    var out = cues.map(function (c) { return { start: c.start, end: c.end, text: "" }; });
    for (var i = 0; i < cues.length; i++) {
      if (stale && stale()) return null;
      try { out[i].text = await tr.translate(cues[i].text.replace(/<[^>]+>/g, "")); } catch (e) { out[i].text = cues[i].text; }
      if (onProgress && i % 20 === 0) onProgress(i, cues.length);
    }
    return out;
  }
  function detectLang(cues) {
    var txt = cues.slice(0, 400).map(function (c) { return c.text; }).join(" "), n = function (re) { return (txt.match(re) || []).length; };
    if (n(/[가-힯]/g) > 30) return "ko"; if (n(/[぀-ヿ]/g) > 30) return "ja"; if (n(/[一-鿿]/g) > 30) return "zh"; if (n(/[฀-๿]/g) > 30) return "th";
    if (n(/[؀-ۿ]/g) > 30) return "ar"; if (n(/[ऀ-ॿ]/g) > 30) return "hi"; if (n(/[Ѐ-ӿ]/g) > 30) return "ru";
    var w = " " + txt.toLowerCase().replace(/[^a-zà-ỹçğışöüñãõâêôáéíóú]+/g, " ") + " ", sets = { en: ["the", "you", "and", "what"], es: ["que", "el", "por", "qué"], fr: ["je", "pas", "vous", "ça"], de: ["ich", "nicht", "und", "das"], pt: ["não", "você", "isso", "está"], id: ["yang", "tidak", "aku", "apa"] }, best = "en", bs = 0;
    Object.keys(sets).forEach(function (k) { var s = 0; sets[k].forEach(function (x) { s += (w.split(" " + x + " ").length - 1); }); if (s > bs) { bs = s; best = k; } });
    return best;
  }
  // a cue at time t (binary search)
  function at(cues, t) { var lo = 0, hi = cues.length - 1; while (lo <= hi) { var mid = (lo + hi) >> 1; if (cues[mid].end < t) lo = mid + 1; else if (cues[mid].start > t) hi = mid - 1; else return cues[mid]; } return null; }

  window.VSUB = { parse: parse, decodeText: decodeText, fromBuffer: fromBuffer, align: align, apply: apply, at: at, find: find, load: load, resync: resync, search: search,
    status: status, setKeys: setKeys, translate: translate, canTranslate: canTranslate, detectLang: detectLang, parseSE: parseSE, helper: helper, GOOD: GOOD };
})();
