/* Vesper subtitle finder: the network half (SubDL, OpenSubtitles, Wyzie). Ported from PerfectSubs.
   It runs inside the Vesper helper (extension/bg.js) and the laptop app (desktop/main.js): the API keys you type
   into Vesper's subtitle settings are kept there, never on the website. The website only asks "find subtitles for
   tt1234567 S1E2" and gets back the list and the files; parsing, timing and syncing happen in the page (vsubs.js).
   Same file in extension/ and desktop/ (copy it when it changes). */
(function (root) {
  var OS_API = "https://api.opensubtitles.com/api/v1";
  var SUBDL_API = "https://api.subdl.com/api/v1/subtitles";
  var SUBDL_DL = "https://dl.subdl.com";
  var WYZIE_API = "https://sub.wyzie.io";
  var APP_UA = "Vesper v1.1";
  var mem = { osToken: null, wyzieSrc: null, imdb: {} };

  function norm(t) {
    return String(t || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, "and")
      .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }
  function parseSE(name) {
    var n = String(name || ""), m = n.match(/s(\d{1,2})[ ._-]*e(\d{1,3})(?!\d)/i) || n.match(/(?<!\d)(\d{1,2})x(\d{2,3})(?!\d)/i);
    if (m) return { season: +m[1], episode: +m[2] };
    m = n.match(/\bs(\d{1,2})\b|season[ ._-]*(\d{1,2})\b/i);
    return m ? { season: +(m[1] || m[2]), episode: null } : { season: null, episode: null };
  }

  // ---- IMDb id from a title (no key needed) ----
  async function imdbLookup(q) {
    var key = norm(q.title) + ":" + (q.isShow ? "s" : "m") + ":" + (q.year || "");
    if (key in mem.imdb) return mem.imdb[key];
    var first = norm(q.title)[0], letter = /[a-z0-9]/.test(first || "") ? first : "x";
    var r = await fetch("https://v3.sg.media-imdb.com/suggestion/" + letter + "/" + encodeURIComponent(String(q.title).trim()) + ".json");
    if (!r.ok) return null;
    var d = ((await r.json()) || {}).d || [], best = null;
    var showT = ["tvSeries", "tvMiniSeries"], movieT = ["movie", "tvMovie", "video", "short"];
    d.forEach(function (x, i) {
      if (!/^tt\d+$/.test(x.id || "")) return;
      var s = -i * 0.5;
      if (norm(x.l) === norm(q.title)) s += 5; else if (norm(x.l).indexOf(norm(q.title)) >= 0 || norm(q.title).indexOf(norm(x.l)) >= 0) s += 1.5;
      if (q.isShow != null) { if ((q.isShow ? showT : movieT).indexOf(x.qid) >= 0) s += 3; else if ((q.isShow ? movieT : showT).indexOf(x.qid) >= 0) s -= 3; }
      if (q.year && x.y) s -= Math.min(Math.abs(+q.year - x.y), 5) * (q.isShow ? 0.3 : 1);
      if (!best || s > best.s) best = { s: s, id: x.id, title: x.l, year: x.y };
    });
    var out = best && best.s > 2 ? { id: best.id, title: best.title, year: best.year } : null;
    mem.imdb[key] = out; return out;
  }

  // ---- OpenSubtitles ----
  function osHeaders(s, token) {
    var h = { "Api-Key": s.osKey, "Content-Type": "application/json", Accept: "application/json", "X-User-Agent": APP_UA };
    if (token) h.Authorization = "Bearer " + token;
    return h;
  }
  async function osToken(s, force) {
    if (!s.osUser || !s.osPass) return null;
    if (mem.osToken && !force) return mem.osToken;
    var r = await fetch(OS_API + "/login", { method: "POST", headers: osHeaders(s), body: JSON.stringify({ username: s.osUser, password: s.osPass }) });
    if (!r.ok) throw new Error("OpenSubtitles sign-in failed (" + r.status + ")");
    mem.osToken = (await r.json()).token; return mem.osToken;
  }
  async function osSearch(s, q) {
    if (!s.osKey) return [];
    var p = { languages: q.lang }, imdbNum = q.imdb ? String(parseInt(q.imdb.slice(2), 10)) : null;
    if (q.episode) { if (imdbNum) p.parent_imdb_id = imdbNum; else p.query = q.title; p.season_number = q.season || 1; p.episode_number = q.episode; }
    else if (imdbNum) p.imdb_id = imdbNum;
    else { p.query = q.title; if (q.year) p.year = q.year; }
    // OpenSubtitles wants lowercase, sorted params (else it redirects)
    var qs = new URLSearchParams(Object.keys(p).sort().map(function (k) { return [k, String(p[k]).toLowerCase()]; }));
    var r = await fetch(OS_API + "/subtitles?" + qs, { headers: osHeaders(s) });
    if (!r.ok) throw new Error("OpenSubtitles search failed (" + r.status + ")");
    var data = ((await r.json()) || {}).data || [];
    return data.filter(function (d) { return d.attributes && d.attributes.files && d.attributes.files.length; }).map(function (d) {
      var a = d.attributes, fd = a.feature_details || {};
      return { source: "OpenSubtitles", id: String(a.files[0].file_id), release: a.release || a.files[0].file_name || fd.title,
        title: fd.parent_title || fd.title || "", year: fd.year, season: fd.season_number, episode: fd.episode_number, byId: !!imdbNum,
        downloads: a.download_count || 0, trusted: !!a.from_trusted, hi: !!a.hearing_impaired, machine: !!(a.machine_translated || a.ai_translated) };
    });
  }
  async function osDownload(s, fileId) {
    var token = await osToken(s);
    function req() { return fetch(OS_API + "/download", { method: "POST", headers: osHeaders(s, token), body: JSON.stringify({ file_id: +fileId, sub_format: "srt" }) }); }
    var r = await req();
    if (r.status === 401 && token) { token = await osToken(s, true); r = await req(); }
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || !j.link) throw new Error(j.message || "OpenSubtitles download failed (" + r.status + ") — daily limit? Add your OpenSubtitles sign-in in subtitle settings.");
    var f = await fetch(j.link);
    if (!f.ok) throw new Error("Subtitle file fetch failed (" + f.status + ")");
    return f.arrayBuffer();
  }

  // ---- SubDL ----
  async function subdlSearch(s, q) {
    if (!s.subdlKey) return [];
    var p = new URLSearchParams({ api_key: s.subdlKey, languages: String(q.lang).toUpperCase(), subs_per_page: "30" });
    if (q.imdb) p.set("imdb_id", q.imdb); else p.set("film_name", q.title);
    if (q.episode) { p.set("type", "tv"); p.set("season_number", String(q.season || 1)); p.set("episode_number", String(q.episode)); }
    else { if (!q.isShow) p.set("type", "movie"); if (q.year && !q.imdb) p.set("year", String(q.year)); }
    var j = null;
    for (var at = 0; at < 4; at++) {   // the free tier answers "service_busy" when asked too fast
      if (at) await new Promise(function (ok) { setTimeout(ok, 1500 * at); });
      var r = await fetch(SUBDL_API + "?" + p);
      if (!r.ok && r.status !== 403 && r.status !== 429) throw new Error("SubDL search failed (" + r.status + ")");
      j = await r.json().catch(function () { return { status: false, error: "service_busy" }; });
      if (!(j.status === false && /busy|rate|limit/i.test(j.error + " " + j.message))) break;
    }
    if (j.status === false) {
      if (/not\s*found|can't find|no subtitles/i.test((j.message || "") + " " + (j.error || ""))) return [];
      throw new Error("SubDL: " + (j.message || j.error || "search failed") + (j.statusCode === 403 ? " — check your SubDL key" : ""));
    }
    var film = (j.results && j.results[0]) || {};
    return (j.subtitles || []).map(function (x) {
      return { source: "SubDL", id: x.url || x.download_link, release: x.release_name || x.name, title: film.name || "", year: film.year,
        season: q.episode ? x.season : null, episode: x.episode, episodeFrom: x.episode_from, episodeEnd: x.episode_end, fullSeason: !!x.full_season,
        byId: !!q.imdb, downloads: 0, trusted: false, hi: !!x.hi };
    });
  }
  async function subdlDownload(path) {
    var url = /^https?:/.test(path) ? path : SUBDL_DL + (path.charAt(0) === "/" ? "" : "/") + path;
    if (!/^https:\/\/([a-z0-9-]+\.)*subdl\.com\//i.test(url)) throw new Error("Not a SubDL file");
    var r = await fetch(url);
    if (!r.ok) throw new Error("SubDL download failed (" + r.status + ")");
    return r.arrayBuffer();
  }

  // ---- Wyzie (several subtitle sites in one; needs the IMDb id) ----
  async function wyzieSources(s) {
    if (mem.wyzieSrc) return mem.wyzieSrc;
    var list = "all";
    try { var j = await (await fetch(WYZIE_API + "/sources?key=" + encodeURIComponent(s.wyzieKey))).json(), av = j.available || j.free || j.allFree;
      if (Array.isArray(av) && av.length) list = av.filter(function (x) { return x !== "ai"; }).join(","); } catch (e) {}
    mem.wyzieSrc = list; return list;
  }
  async function wyzieSearch(s, q) {
    if (!s.wyzieKey || !q.imdb) return [];
    var p = new URLSearchParams({ id: q.imdb, language: q.lang, key: s.wyzieKey, source: await wyzieSources(s) });
    if (q.episode) { p.set("season", String(q.season || 1)); p.set("episode", String(q.episode)); }
    var r = await fetch(WYZIE_API + "/search?" + p);
    if (r.status === 404) return [];
    var j = await r.json().catch(function () { return null; });
    if (!r.ok) throw new Error("Wyzie: " + ((j && j.message) || r.status));
    var list = Array.isArray(j) ? j : (j && (j.subtitles || j.results)) || [];
    return list.filter(function (x) { return x.url && !x.ai; }).map(function (x) {
      return { source: "Wyzie", via: x.source, id: x.url, release: x.release || x.fileName || x.media, title: x.media || "", season: q.season, episode: q.episode,
        byId: true, downloads: x.downloadCount || 0, trusted: false, hi: !!x.isHearingImpaired, origin: x.origin };
    });
  }
  async function wyzieDownload(url) {
    if (!/^https:\/\//i.test(url)) throw new Error("Not a subtitle file");
    var r = await fetch(url);
    if (!r.ok) throw new Error("Wyzie download failed (" + r.status + ")");
    return r.arrayBuffer();
  }

  // ---- ranking ----
  function score(it, q) {
    var s = Math.log10((it.downloads || 0) + 1);
    if (it.byId) s += 3; else if (q.title && norm(it.title) === norm(q.title)) s += 2;
    if (it.trusted) s += 1.5; if (it.hi) s -= 0.5; if (it.machine) s -= 3;
    if (q.year && it.year && !q.episode && +it.year !== +q.year) s -= 2;
    if (q.episode) {
      var E = +q.episode, SN = +(q.season || 1), nm = parseSE(it.release), covers = it.episodeFrom && it.episodeEnd > it.episodeFrom && E >= it.episodeFrom && E <= it.episodeEnd;
      if (nm.season != null && nm.season !== SN) s -= 6;
      if (+it.episode === E && !covers) s += 4; else if (covers || it.fullSeason) s += 2.5; else if (it.episode) s -= 5;
      if (nm.episode != null && nm.episode !== E && !covers && !it.fullSeason) s -= 3;
    }
    if (/\b(nf|netflix)\b/i.test(it.release || "")) s += 2.5; else if (/web[-. ]?(dl|rip)|\bweb\b/i.test(it.release || "") || it.origin === "WEB") s += 1.5;
    return s;
  }

  // keys = { osKey, osUser, osPass, subdlKey, wyzieKey }; q = { title, year, imdb, season, episode, isShow, lang }
  async function search(keys, q) {
    var s = keys || {};
    if (!s.osKey && !s.subdlKey && !s.wyzieKey) return { results: [], errors: ["nokeys"], imdb: null };
    q = Object.assign({}, q, { lang: String(q.lang || "en").slice(0, 2).toLowerCase() });
    if (q.isShow == null) q.isShow = q.episode ? true : null;
    var imdb = q.imdb ? { id: q.imdb } : await imdbLookup(q).catch(function () { return null; });
    if (imdb) q.imdb = imdb.id;
    var st = await Promise.allSettled([osSearch(s, q), subdlSearch(s, q), wyzieSearch(s, q)]);
    var errors = st.filter(function (x) { return x.status === "rejected"; }).map(function (x) { return String((x.reason && x.reason.message) || x.reason); });
    var seen = {}, results = [];
    st.forEach(function (x) { if (x.status === "fulfilled") x.value.forEach(function (r) { var k = r.source + ":" + r.id; if (seen[k]) return; seen[k] = 1; r.score = score(r, q); results.push(r); }); });
    results.sort(function (a, b) { return b.score - a.score; });
    return { results: results.slice(0, 60), errors: errors, imdb: imdb };
  }
  async function download(keys, item) {
    if (!item || typeof item.id !== "string") throw new Error("Nothing to download");
    return item.source === "OpenSubtitles" ? osDownload(keys || {}, item.id) : item.source === "Wyzie" ? wyzieDownload(item.id) : subdlDownload(item.id);
  }
  function has(keys) { keys = keys || {}; return { os: !!keys.osKey, osLogin: !!(keys.osUser && keys.osPass), subdl: !!keys.subdlKey, wyzie: !!keys.wyzieKey }; }
  // ArrayBuffer → base64 (messages between the helper and the page carry text)
  function b64(buf) { var b = new Uint8Array(buf), s = "", i; for (i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }

  root.VSS = { search: search, download: download, has: has, b64: b64, imdbLookup: imdbLookup };
})(typeof self !== "undefined" ? self : globalThis);
