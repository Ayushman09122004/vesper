#!/usr/bin/env node
// The world's best-known films and series that no Indian app has (Attack on Titan, How I Met Your Mother, Lost …), and the
// best of every film-making country (Korea, Japan, France, Spain, the Nordics, Türkiye, Iran, Thailand …), from TMDB:
// the titles most people have rated, minus everything already in catalog.json and catalog-more.json. They play
// through the free servers and FebBox; the apps treat this file like worldwide.json (titles the catalog knows are merged).
//   TMDB_KEY=<v3 key> node tools/build-famous.mjs <out> [catalog.json] [catalog-more.json] [old famous.json]
// Output (v1): { v, generated, lists: {fam_m, fam_s, fam_a, aw_…}, dates: {}, titles: [title…] } — a title as in worldwide.json
// plus lang (its original language). aw_oscar, aw_cannes, aw_venice, aw_berlin: "IMDb id|title|year", newest first.
// Incremental: titles already in the old file are kept; a twentieth of them is refreshed on every run.
import fs from "node:fs";

const KEY = process.env.TMDB_KEY;
if (!KEY) { console.error("TMDB_KEY is not set"); process.exit(1); }
const [OUT = "famous.json", CAT, MORE, OLD] = process.argv.slice(2);
const API = "https://api.themoviedb.org/3", IMG = "https://image.tmdb.org/t/p/", CM = "https://v3-cinemeta.strem.io";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, tries = 4, head = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { accept: "application/json", ...head }, signal: AbortSignal.timeout(20000) });
      if (r.status === 429) { await sleep(2000 * (i + 1)); continue; }
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { if (i === tries - 1) { console.warn("gave up:", url.replace(KEY, "…"), e.message); return null; } await sleep(1000 * (i + 1)); }
  }
  return null;
}
const tmdb = (path, q = {}) => get(API + path + "?" + new URLSearchParams({ api_key: KEY, language: "en-US", ...q }));
async function pool(items, n, fn) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}
const load = (f) => { try { return f && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; } catch (e) { console.warn("unreadable:", f, e.message); return null; } };
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]+/gu, "");

// ---- what Vesper has already: by IMDb id, and by name + kind + year (one year either way) ------------------------------
const imdbs = new Set(), names = new Set();
const known = (type, year, ...ns) => { for (const n of ns) { const k = norm(n); if (k) for (const d of [-1, 0, 1]) names.add(type + "|" + k + "|" + (year + d)); } };
const cat = load(CAT), more = load(MORE);
if (cat) for (const t of cat.titles || []) { if (t.imdb_id) imdbs.add(t.imdb_id); known(t.type, t.year || 0, t.title, t.otitle); }
if (more && more.r) { const ix = Object.fromEntries(more.f.map((k, i) => [k, i])); for (const r of more.r) known(r[ix.type] === "S" ? "SHOW" : "MOVIE", r[ix.year] || 0, r[ix.title], r[ix.otitle]); }
console.log("already in Vesper:", imdbs.size, "IMDb ids,", names.size / 3 | 0, "names");
if (CAT && imdbs.size < 1000) { console.error("the catalog looks empty"); process.exit(1); }

// ---- the most-rated films and series on TMDB ----------------------------------------------------------------------------
const NOTV = "10763,10764,10766,10767";   // no news, reality, soaps, talk shows
const SRC = [
  { kind: "movie", path: "/discover/movie", pages: 200, query: { sort_by: "vote_count.desc", "vote_count.gte": 900 } },
  { kind: "tv", path: "/discover/tv", pages: 110, query: { sort_by: "vote_count.desc", "vote_count.gte": 180, without_genres: NOTV } },
  // well known at home, with fewer ratings on TMDB
  { kind: "tv", path: "/discover/tv", pages: 15, query: { with_original_language: "ja", with_genres: "16", sort_by: "vote_count.desc", "vote_count.gte": 60 } },
  { kind: "tv", path: "/discover/tv", pages: 10, query: { with_original_language: "ko", sort_by: "vote_count.desc", "vote_count.gte": 25, without_genres: NOTV } },
  { kind: "tv", path: "/discover/tv", pages: 6, query: { with_origin_country: "IN", sort_by: "vote_count.desc", "vote_count.gte": 8, without_genres: "10763,10767" } },
  { kind: "movie", path: "/discover/movie", pages: 25, query: { with_original_language: "hi", sort_by: "vote_count.desc", "vote_count.gte": 30 } },
  { kind: "movie", path: "/discover/movie", pages: 10, query: { with_original_language: "ko", sort_by: "vote_count.desc", "vote_count.gte": 60 } },
  { kind: "movie", path: "/discover/movie", pages: 10, query: { with_original_language: "ja", sort_by: "vote_count.desc", "vote_count.gte": 150 } },
  { kind: "movie", path: "/discover/movie", pages: 8, query: { with_original_language: "te|ta|ml", sort_by: "vote_count.desc", "vote_count.gte": 40 } },
];
// world cinema, by original language: [pages of films, pages of series, fewest ratings a film needs, a series needs]
const LANDS = {
  ko: [30, 25, 25, 6], ja: [30, 12, 60, 8], fr: [30, 8, 80, 12], es: [25, 15, 80, 20], it: [18, 5, 80, 10], de: [14, 7, 80, 12],
  zh: [20, 12, 20, 4], cn: [20, 4, 30, 4], tr: [10, 12, 20, 5], th: [8, 8, 12, 4], fa: [8, 1, 12, 5], ru: [10, 5, 40, 10], pt: [10, 5, 40, 10],
  sv: [6, 4, 40, 10], da: [6, 4, 40, 10], no: [5, 3, 30, 10], fi: [2, 2, 30, 8], is: [2, 1, 20, 8], pl: [6, 3, 40, 8], nl: [4, 3, 40, 8],
  hu: [2, 1, 40, 8], cs: [3, 1, 40, 8], ro: [2, 1, 30, 8], el: [1, 1, 30, 8], sr: [2, 1, 30, 8], uk: [1, 1, 25, 8], he: [2, 2, 25, 8], ar: [3, 2, 20, 6],
  id: [4, 1, 20, 5], vi: [2, 1, 12, 5], tl: [2, 1, 15, 5],
};
for (const [l, [mp, tp, mv, tv]] of Object.entries(LANDS)) {
  SRC.push({ kind: "movie", path: "/discover/movie", pages: mp, world: 1, query: { with_original_language: l, sort_by: "vote_count.desc", "vote_count.gte": mv } });
  SRC.push({ kind: "tv", path: "/discover/tv", pages: tp, world: 1, query: { with_original_language: l, sort_by: "vote_count.desc", "vote_count.gte": tv, without_genres: NOTV + (l === "ja" ? ",16" : "") } });
}
const want = new Map(); let asked = 0;
const jobs = SRC.flatMap((s) => Array.from({ length: s.pages }, (_, i) => ({ s, page: i + 1 })));
await pool(jobs, 10, async ({ s, page }) => {
  const j = await tmdb(s.path, { ...s.query, page, include_adult: "false" });
  for (const r of (j && j.results) || []) {
    asked++;
    if (r.adult || !r.poster_path || !r.backdrop_path) continue;
    if (s.world && (r.vote_average || 0) < 6) continue;   // (the good ones)
    const m = s.kind === "movie", type = m ? "MOVIE" : "SHOW", year = +String((m ? r.release_date : r.first_air_date) || "").slice(0, 4) || 0;
    if ([m ? r.title : r.name, m ? r.original_title : r.original_name].some((n) => names.has(type + "|" + norm(n) + "|" + year))) continue;
    want.set((m ? "wm" : "ws") + r.id, { kind: s.kind, id: r.id, votes: r.vote_count || 0, lang: r.original_language || "" });
  }
});
// the films that won the big prizes (Wikidata: always up to date), whether an app here has them or not
const PRIZES = { aw_oscar: "Q105304", aw_cannes: "Q179808", aw_venice: "Q209459", aw_berlin: "Q154590" }, awards = {};
for (const [k, q] of Object.entries(PRIZES)) {
  const sparql = `SELECT ?imdb (SAMPLE(?n) AS ?name) (MIN(YEAR(?d)) AS ?y) WHERE { ?f p:P166/ps:P166 wd:${q} ; wdt:P345 ?imdb ; wdt:P577 ?d . FILTER(STRSTARTS(?imdb,"tt")) OPTIONAL { ?f rdfs:label ?n FILTER(LANG(?n)="en") } } GROUP BY ?imdb ORDER BY DESC(?y)`;
  const j = await get("https://query.wikidata.org/sparql?" + new URLSearchParams({ format: "json", query: sparql }), 3, { "user-agent": "film-list-builder/1.0" });
  const rows = ((j && j.results && j.results.bindings) || []).map((b) => ({ imdb: b.imdb.value, name: ((b.name && b.name.value) || "").replace(/ \((film|\d{4} film|.* film)\)$/, ""), y: +(b.y && b.y.value) || 0 }));
  awards[k] = rows; console.log(k, rows.length, "winners:", rows.slice(0, 5).map((x) => x.name + " " + x.y).join(", "));
}
await pool(Object.values(awards).flat(), 8, async (x) => {
  if (imdbs.has(x.imdb)) return;
  const f = await tmdb("/find/" + x.imdb, { external_source: "imdb_id" }), r = f && f.movie_results && f.movie_results[0];
  if (!r) return; x.name = r.title || x.name; x.y = +String(r.release_date || "").slice(0, 4) || x.y;
  if (r.poster_path && r.backdrop_path && !names.has("MOVIE|" + norm(r.title) + "|" + x.y) && !want.has("wm" + r.id)) want.set("wm" + r.id, { kind: "movie", id: r.id, votes: r.vote_count || 0, lang: r.original_language || "" });
});
console.log("looked at", asked, "well-known titles; not in Vesper yet:", want.size);

// ---- their details --------------------------------------------------------------------------------------------------------
const GEN_M = { 28: "act", 12: "act", 16: "ani", 35: "cmy", 80: "crm", 99: "doc", 18: "drm", 10751: "fml", 14: "fnt", 36: "hst", 27: "hrr", 10402: "msc", 9648: "trl", 10749: "rma", 878: "scf", 10770: "drm", 53: "trl", 10752: "war", 37: "wsn" };
const GEN_S = { 10759: "act", 16: "ani", 35: "cmy", 80: "crm", 99: "doc", 18: "drm", 10751: "fml", 10762: "fml", 9648: "trl", 10764: "rly", 10765: "scf", 10766: "drm", 10767: "rly", 10768: "war", 37: "wsn" };
function trailers(d) {
  const v = ((d.videos && d.videos.results) || []).filter((x) => x.site === "YouTube" && /^(Trailer|Teaser)$/.test(x.type) && /^[\w-]{11}$/.test(x.key));
  v.sort((a, b) => (b.type === "Trailer") - (a.type === "Trailer") || (b.official === true) - (a.official === true) || (b.iso_639_1 === "en") - (a.iso_639_1 === "en"));
  return [...new Set(v.map((x) => x.key))].slice(0, 2);
}
const votes = (n, m) => Math.round((n || 0) * (m ? 60 : 120));   // TMDB's count → about IMDb's (the catalog counts IMDb votes)
const cut = (s, n) => { s = String(s || "").trim(); if (s.length <= n) return s; s = s.slice(0, n); return s.slice(0, s.lastIndexOf(" ")).replace(/[ ,;:.]+$/, "") + "…"; };
const old = new Map(((load(OLD) || {}).titles || []).map((t) => [t.id, t])), turn = Math.floor(Date.now() / 432e5) % 20;   // twice a day: everything is new again after ten days
let fresh = 0;
const titles = (await pool([...want.keys()], 10, async (id) => {
  const o = old.get(id), w = want.get(id), m = w.kind === "movie";
  if (o && w.id % 20 !== turn) { if (w.votes) o.votes = votes(w.votes, m); if (w.lang) o.lang = w.lang; return o; }
  const d = await tmdb((m ? "/movie/" : "/tv/") + w.id, { append_to_response: "external_ids,credits,videos", include_video_language: "en,null" });
  if (!d) return o || null; fresh++;
  const gm = m ? GEN_M : GEN_S, date = (m ? d.release_date : d.first_air_date) || "";
  const t = {
    id, tmdb: d.id, type: m ? "MOVIE" : "SHOW", title: m ? d.title : d.name, year: +date.slice(0, 4) || null, desc: cut(d.overview, 240),
    votes: votes(d.vote_count, m), pop: Math.round((d.popularity || 0) * 100) / 100, genres: [...new Set((d.genres || []).map((g) => gm[g.id]).filter(Boolean))].slice(0, 5),
    countries: (m ? (d.production_countries || []).map((c) => c.iso_3166_1) : d.origin_country || []).slice(0, 4),
    imdb_id: (d.external_ids && d.external_ids.imdb_id) || d.imdb_id || null, poster: d.poster_path ? IMG + "w500" + d.poster_path : null, backdrop: d.backdrop_path ? IMG + "w1280" + d.backdrop_path : null,
    lang: d.original_language || w.lang, cast: ((d.credits && d.credits.cast) || []).slice(0, 5).map((c) => c.name),
    dirs: m ? ((d.credits && d.credits.crew) || []).filter((c) => c.job === "Director").slice(0, 2).map((c) => c.name) : (d.created_by || []).slice(0, 2).map((c) => c.name), avail: [],
  };
  const tr = trailers(d); if (tr.length) t.trl = tr;
  const orig = m ? d.original_title : d.original_name; if (orig && orig !== t.title) t.otitle = orig;
  const rt = m ? d.runtime : (d.episode_run_time || [])[0]; if (rt) t.runtime = rt;
  if (!m) { t.seasons = d.number_of_seasons || 0; t.eps = d.number_of_episodes || 0; }
  if (o && o.imdb) t.imdb = o.imdb;
  return t.poster && t.desc && t.imdb_id ? t : null;
})).filter((t) => t && !imdbs.has(t.imdb_id));
console.log("details fetched:", fresh, "kept from last time:", titles.length - Math.min(fresh, titles.length));

// IMDb ratings (the apps show IMDb scores everywhere)
await pool(titles.filter((t) => !t.imdb), 8, async (t) => {
  const j = await get(CM + "/meta/" + (t.type === "SHOW" ? "series/" : "movie/") + t.imdb_id + ".json", 2), r = j && j.meta && parseFloat(j.meta.imdbRating);
  if (r > 0) t.imdb = r;
});

// ---- rows: the best known of them, good ones only -------------------------------------------------------------------------
titles.sort((a, b) => b.votes - a.votes);
const anime = (t) => t.genres.includes("ani") && t.countries.includes("JP"), good = (t, r) => (t.imdb || 0) >= r;
const lists = {
  fam_m: titles.filter((t) => t.type === "MOVIE" && !anime(t) && good(t, 7.2)).slice(0, 60).map((t) => t.id),
  fam_s: titles.filter((t) => t.type === "SHOW" && !anime(t) && good(t, 7.8)).slice(0, 60).map((t) => t.id),
  fam_a: titles.filter((t) => anime(t) && good(t, 7.5)).slice(0, 60).map((t) => t.id),
};
const oldL = (load(OLD) || {}).lists || {};
for (const k of Object.keys(PRIZES)) lists[k] = awards[k].length > 20 ? awards[k].map((x) => [x.imdb, x.name, x.y].join("|")) : oldL[k] || [];
if (titles.length < 100) { console.error("too little came back:", titles.length); process.exit(1); }
if (old.size && titles.length < old.size * 0.6) { console.error("far fewer than last time:", titles.length, "was", old.size); process.exit(1); }
fs.writeFileSync(OUT, JSON.stringify({ v: 1, generated: new Date().toISOString(), source: "TMDB", lists, dates: {}, titles }));
console.log("wrote", OUT, titles.length, "titles (" + titles.filter((t) => t.type === "SHOW").length + " series),", titles.filter((t) => t.imdb).length, "with IMDb ratings,", (fs.statSync(OUT).size / 1024).toFixed(0), "KB");
const by = {}; for (const t of titles) (by[t.lang] = by[t.lang] || [0, 0])[t.type === "SHOW" ? 1 : 0]++;
console.log("by language (films/series):", Object.entries(by).sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]).slice(0, 40).map(([l, n]) => l + " " + n.join("/")).join(", "));
console.log("best known:", titles.slice(0, 12).map((t) => t.title).join(", "));
