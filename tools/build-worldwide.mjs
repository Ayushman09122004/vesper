#!/usr/bin/env node
// Worldwide new & popular for Vesper, from TMDB: what's trending around the world, big in America, Korea, Japan and
// Britain, new films and series, in cinemas now and coming soon. Titles that aren't on your Indian apps play through
// the free servers. The apps match titles they already know (same IMDb id) to their catalog entry.
//   TMDB_KEY=<v3 key> node tools/build-worldwide.mjs [out=worldwide.json]
// Output (v1): { v, generated, lists: {key: [id…]}, dates: {id: "YYYY-MM-DD"}, titles: [title…] }
// A title looks like a catalog.json title (id, type, title, year, desc, imdb, votes, pop, genres, countries, runtime,
// cast, dirs, imdb_id, poster, backdrop, avail: []) plus tmdb (its TMDB id).
import fs from "node:fs";

const KEY = process.env.TMDB_KEY;
if (!KEY) { console.error("TMDB_KEY is not set"); process.exit(1); }
const OUT = process.argv[2] || "worldwide.json";
const API = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p/";
const CM = "https://v3-cinemeta.strem.io";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20000) });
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

// official YouTube trailers first (then teasers), English/Korean first, newest first; up to 3 keys
function trailers(d) {
  const v = ((d && d.videos && d.videos.results) || []).filter((x) => x.site === "YouTube" && /^(Trailer|Teaser)$/.test(x.type) && /^[\w-]{11}$/.test(x.key));
  v.sort((a, b) => (b.type === "Trailer") - (a.type === "Trailer") || (b.official === true) - (a.official === true) ||
    (/^(en|ko)$/.test(b.iso_639_1)) - (/^(en|ko)$/.test(a.iso_639_1)) || String(b.published_at || "").localeCompare(String(a.published_at || "")));
  return [...new Set(v.map((x) => x.key))].slice(0, 3);
}
const day = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const TODAY = day(0);

// ---- the lists ----------------------------------------------------------------------------------------------------
// each entry: key → [{kind: "movie"|"tv", path, query, pages}], results keep TMDB's order (most popular first)
const recentTv = { "air_date.gte": day(-120), "air_date.lte": day(7) };
const LISTS = {
  trend_day: [{ kind: "all", path: "/trending/all/day", pages: 2 }],
  trend_week: [{ kind: "all", path: "/trending/all/week", pages: 3 }],
  trend_m: [{ kind: "movie", path: "/trending/movie/week", pages: 2 }],
  trend_s: [{ kind: "tv", path: "/trending/tv/week", pages: 2 }],
  us_m: [{ kind: "movie", path: "/discover/movie", pages: 2, query: { with_origin_country: "US", "primary_release_date.gte": day(-365), "primary_release_date.lte": TODAY, "vote_count.gte": 80, sort_by: "popularity.desc" } }],
  us_s: [{ kind: "tv", path: "/discover/tv", pages: 2, query: { with_origin_country: "US", ...recentTv, "vote_count.gte": 40, sort_by: "popularity.desc", without_genres: "10762,10763,10764,10766,10767" } }],
  kr_s: [{ kind: "tv", path: "/discover/tv", pages: 2, query: { with_origin_country: "KR", ...recentTv, "vote_count.gte": 5, sort_by: "popularity.desc", without_genres: "10762,10763,10764,10766,10767" } }],
  kr_m: [{ kind: "movie", path: "/discover/movie", pages: 1, query: { with_origin_country: "KR", "primary_release_date.gte": day(-730), "primary_release_date.lte": TODAY, "vote_count.gte": 15, sort_by: "popularity.desc" } }],
  jp_ani: [{ kind: "tv", path: "/discover/tv", pages: 2, query: { with_origin_country: "JP", with_genres: "16", ...recentTv, "vote_count.gte": 5, sort_by: "popularity.desc" } }],
  gb_s: [{ kind: "tv", path: "/discover/tv", pages: 1, query: { with_origin_country: "GB", ...recentTv, "vote_count.gte": 15, sort_by: "popularity.desc", without_genres: "10762,10763,10764,10766,10767" } }],
  new_m: [{ kind: "movie", path: "/discover/movie", pages: 2, query: { "primary_release_date.gte": day(-60), "primary_release_date.lte": TODAY, "vote_count.gte": 25, sort_by: "popularity.desc" } }],
  new_s: [{ kind: "tv", path: "/discover/tv", pages: 2, query: { "first_air_date.gte": day(-75), "first_air_date.lte": TODAY, "vote_count.gte": 10, sort_by: "popularity.desc", without_genres: "10762,10763,10764,10766,10767" } }],
  cinema: [{ kind: "movie", path: "/movie/now_playing", pages: 2, query: { region: "US" }, minPop: 5 }],
  soon: [
    { kind: "movie", path: "/movie/upcoming", pages: 3, query: { region: "US" }, minPop: 8, after: day(1) },
    { kind: "tv", path: "/discover/tv", pages: 2, query: { "first_air_date.gte": day(1), "first_air_date.lte": day(45), sort_by: "popularity.desc", without_genres: "10762,10763,10764,10766,10767" }, minPop: 8 },
  ],
};
const MAX = { trend_day: 30, trend_week: 40 };

const GEN_M = { 28: "act", 12: "act", 16: "ani", 35: "cmy", 80: "crm", 99: "doc", 18: "drm", 10751: "fml", 14: "fnt", 36: "hst", 27: "hrr", 10402: "msc", 9648: "trl", 10749: "rma", 878: "scf", 10770: "drm", 53: "trl", 10752: "war", 37: "wsn" };
const GEN_S = { 10759: "act", 16: "ani", 35: "cmy", 80: "crm", 99: "doc", 18: "drm", 10751: "fml", 10762: "fml", 9648: "trl", 10764: "rly", 10765: "scf", 10766: "drm", 10767: "rly", 10768: "war", 37: "wsn" };

const lists = {}, dates = {}, want = new Map();   // want: "movie:123" → {kind, id}
for (const [key, srcs] of Object.entries(LISTS)) {
  const ids = [];
  for (const s of srcs) {
    for (let page = 1; page <= (s.pages || 1); page++) {
      const j = await tmdb(s.path, { ...(s.query || {}), page });
      for (const r of (j && j.results) || []) {
        const kind = s.kind === "all" ? r.media_type : s.kind;
        if (kind !== "movie" && kind !== "tv") continue;
        if (r.adult || !r.poster_path) continue;
        if (s.minPop && (r.popularity || 0) < s.minPop) continue;
        if (s.after && (r.release_date || r.first_air_date || "") < s.after) continue;
        const id = (kind === "movie" ? "wm" : "ws") + r.id;
        if (ids.includes(id)) continue;
        ids.push(id); want.set(id, { kind, id: r.id });
        const d = r.release_date || r.first_air_date;
        if (d && (key === "soon" || key.startsWith("new_") || key === "cinema")) dates[id] = d;
      }
    }
  }
  lists[key] = ids.slice(0, MAX[key] || 40);
  console.log(key.padEnd(11), lists[key].length);
}
// soon: nearest date first
lists.soon.sort((a, b) => (dates[a] || "9").localeCompare(dates[b] || "9"));

// ---- the titles ---------------------------------------------------------------------------------------------------
const used = new Set(Object.values(lists).flat());
const titles = (await pool([...used], 8, async (id) => {
  const w = want.get(id), m = w.kind === "movie";
  const d = await tmdb((m ? "/movie/" : "/tv/") + w.id, { append_to_response: "external_ids,credits,videos", include_video_language: "en,ko,null" });
  if (!d) return null;
  const gm = m ? GEN_M : GEN_S, date = (m ? d.release_date : d.first_air_date) || "";
  const t = {
    id, tmdb: d.id, type: m ? "MOVIE" : "SHOW", title: m ? d.title : d.name,
    year: +date.slice(0, 4) || null, desc: d.overview || "",
    votes: d.vote_count || 0, pop: Math.round((d.popularity || 0) * 100) / 100,
    genres: [...new Set((d.genres || []).map((g) => gm[g.id]).filter(Boolean))],
    countries: m ? (d.production_countries || []).map((c) => c.iso_3166_1) : (d.origin_country || []),
    imdb_id: (d.external_ids && d.external_ids.imdb_id) || d.imdb_id || null,
    poster: d.poster_path ? IMG + "w500" + d.poster_path : null,
    backdrop: d.backdrop_path ? IMG + "w1280" + d.backdrop_path : null,
    cast: ((d.credits && d.credits.cast) || []).slice(0, 6).map((c) => c.name),
    dirs: m ? ((d.credits && d.credits.crew) || []).filter((c) => c.job === "Director").slice(0, 2).map((c) => c.name)
      : (d.created_by || []).slice(0, 2).map((c) => c.name),
    avail: [],
  };
  const tr = trailers(d); if (tr.length) t.trl = tr;
  const orig = m ? d.original_title : d.original_name;
  if (orig && orig !== t.title) t.otitle = orig;
  const rt = m ? d.runtime : (d.episode_run_time || [])[0];
  if (rt) t.runtime = rt;
  if (!m) { t.seasons = d.number_of_seasons || 0; t.eps = d.number_of_episodes || 0; }
  if (date) t.added = date;
  return t.poster ? t : null;
})).filter(Boolean);

// IMDb ratings (the apps show IMDb scores everywhere): from Cinemeta, which knows IMDb ids
await pool(titles.filter((t) => t.imdb_id), 6, async (t) => {
  const j = await get(CM + "/meta/" + (t.type === "SHOW" ? "series/" : "movie/") + t.imdb_id + ".json", 2);
  const r = j && j.meta && parseFloat(j.meta.imdbRating);
  if (r > 0) t.imdb = r;
});

const have = new Set(titles.map((t) => t.id));
for (const k of Object.keys(lists)) lists[k] = lists[k].filter((id) => have.has(id));
for (const id of Object.keys(dates)) if (!have.has(id)) delete dates[id];

if (titles.length < 100 || lists.trend_week.length < 10) { console.error("too little came back from TMDB:", titles.length, "titles"); process.exit(1); }
fs.writeFileSync(OUT, JSON.stringify({ v: 1, generated: new Date().toISOString(), source: "TMDB", lists, dates, titles }));
console.log("wrote", OUT, titles.length, "titles,", titles.filter((t) => t.imdb).length, "with IMDb ratings,", (fs.statSync(OUT).size / 1024).toFixed(0), "KB");
