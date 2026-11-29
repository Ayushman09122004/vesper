#!/usr/bin/env node
// Korean films and K-dramas for Vesper's Korean section, from TMDB: latest, trending, most popular, classics,
// acclaimed, hidden gems, genre and theme collections, upcoming, and for dramas what's airing now, new episodes,
// recently completed — with each drama's airing status, latest episode and next episode date (as TMDB lists them).
//   TMDB_KEY=<v3 key> node tools/build-korean.mjs [out=korean.json]
// Output (v1, same shape as worldwide.json): { v, generated, lists: {key: [id…]}, dates: {id: "YYYY-MM-DD"}, titles: [title…] }
// Ids are "wm<tmdb>" / "ws<tmdb>" (the same as worldwide.json, so a title in both is one title).
// A drama also has air: { st: "airing"|"ended"|"upcoming"|"canceled", last: {s,e,d}, next: {s,e,d}, n: episodes }.
import fs from "node:fs";

const KEY = process.env.TMDB_KEY;
if (!KEY) { console.error("TMDB_KEY is not set"); process.exit(1); }
const OUT = process.argv[2] || "korean.json";
const API = "https://api.themoviedb.org/3", IMG = "https://image.tmdb.org/t/p/", CM = "https://v3-cinemeta.strem.io";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20000) });
      if (r.status === 429) { await sleep(1500 * (i + 1)); continue; }
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { if (i === tries - 1) return null; await sleep(800 * (i + 1)); }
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
const NOTV = "10762,10763,10764,10766,10767";   // kids, news, reality, soap, talk: not dramas
const KM = (q, pages = 2, extra = {}) => ({ kind: "movie", path: "/discover/movie", pages, query: { with_origin_country: "KR", ...q }, ...extra });
const KD = (q, pages = 2, extra = {}) => ({ kind: "tv", path: "/discover/tv", pages, query: { with_origin_country: "KR", without_genres: NOTV, ...q }, ...extra });
const MG = (g) => KM({ with_genres: g, "vote_count.gte": 25, sort_by: "popularity.desc" });
const MK = (k) => KM({ with_keywords: k, "vote_count.gte": 10, sort_by: "popularity.desc" });
const DG = (g) => KD({ with_genres: g, "vote_count.gte": 15, sort_by: "popularity.desc" });
const DK = (k) => KD({ with_keywords: k, "vote_count.gte": 10, sort_by: "popularity.desc" });
const LISTS = {
  // Korean movies
  km_latest: [KM({ "primary_release_date.gte": day(-240), "primary_release_date.lte": TODAY, sort_by: "popularity.desc" }, 3)],
  km_trend: [{ kind: "movie", path: "/trending/movie/week", pages: 10, lang: "ko" }, KM({ "primary_release_date.gte": day(-365), sort_by: "popularity.desc" }, 1)],
  km_pop: [KM({ sort_by: "popularity.desc", "vote_count.gte": 60 }, 4)],
  km_all: [KM({ sort_by: "vote_count.desc", "vote_count.gte": 20 }, 15)],   // the big pool: every well-known Korean film
  km_classic: [KM({ "primary_release_date.lte": "2012-12-31", "vote_count.gte": 250, sort_by: "vote_average.desc" }, 3)],
  km_acclaimed: [KM({ "vote_average.gte": 7.3, "vote_count.gte": 400, sort_by: "vote_average.desc" }, 3)],
  km_gems: [KM({ "vote_average.gte": 7, "vote_count.gte": 40, "vote_count.lte": 350, sort_by: "vote_average.desc" }, 2)],
  km_soon: [KM({ "primary_release_date.gte": day(1), "primary_release_date.lte": day(365), sort_by: "popularity.desc" }, 2)],
  km_thriller: [MG("53")], km_crime: [MG("80")], km_action: [MG("28")], km_romance: [MG("10749")], km_comedy: [MG("35")],
  km_horror: [MG("27")], km_mystery: [MG("9648")], km_revenge: [MK("9748")], km_zombie: [MK("12377")], km_killer: [MK("10714")],
  km_history: [MG("36")], km_family: [MG("10751")],
  // K-dramas
  kd_airing: [KD({ with_status: "0", "air_date.gte": day(-10), "air_date.lte": day(10), sort_by: "popularity.desc" }, 3)],
  kd_new: [KD({ "first_air_date.gte": day(-120), "first_air_date.lte": TODAY, sort_by: "popularity.desc" }, 3)],
  kd_trend: [{ kind: "tv", path: "/trending/tv/week", pages: 10, cc: "KR" }, KD({ "air_date.gte": day(-60), sort_by: "popularity.desc" }, 1)],
  kd_pop: [KD({ sort_by: "vote_count.desc" }, 4)],
  kd_all: [KD({ sort_by: "vote_count.desc", "vote_count.gte": 8 }, 15)],   // the big pool: every well-known K-drama
  kd_classic: [KD({ "first_air_date.lte": "2015-12-31", "vote_count.gte": 60, sort_by: "vote_average.desc" }, 3)],
  kd_done: [KD({ with_status: "3", "air_date.gte": day(-150), sort_by: "popularity.desc" }, 2)],
  kd_soon: [KD({ "first_air_date.gte": day(1), "first_air_date.lte": day(240), sort_by: "popularity.desc" }, 2)],
  kd_romance: [DK("9840")], kd_romcom: [KD({ with_genres: "35", with_keywords: "9840", "vote_count.gte": 10, sort_by: "popularity.desc" })], kd_thriller: [DG("80,9648")], kd_crime: [DG("80")], kd_mystery: [DG("9648")],
  kd_fantasy: [DG("10765")], kd_action: [DG("10759")], kd_comedy: [DG("35")], kd_revenge: [DK("9748")], kd_school: [DK("6270")],
  kd_joseon: [DK("232421")], kd_zombie: [DK("12377")], kd_killer: [DK("10714")],
};
const MAX = 60, BIG = { km_all: 300, kd_all: 300 };
const GEN_M = { 28: "act", 12: "act", 16: "ani", 35: "cmy", 80: "crm", 99: "doc", 18: "drm", 10751: "fml", 14: "fnt", 36: "hst", 27: "hrr", 10402: "msc", 9648: "trl", 10749: "rma", 878: "scf", 10770: "drm", 53: "trl", 10752: "war", 37: "wsn" };
const GEN_S = { 10759: "act", 16: "ani", 35: "cmy", 80: "crm", 99: "doc", 18: "drm", 10751: "fml", 10762: "fml", 9648: "trl", 10764: "rly", 10765: "scf", 10766: "drm", 10767: "rly", 10768: "war", 37: "wsn" };

const lists = {}, dates = {}, want = new Map();
for (const [key, srcs] of Object.entries(LISTS)) {
  const ids = [];
  for (const s of srcs) {
    for (let page = 1; page <= (s.pages || 1); page++) {
      const j = await tmdb(s.path, { ...(s.query || {}), page });
      for (const r of (j && j.results) || []) {
        const kind = s.kind;
        if (r.adult || !r.poster_path) continue;
        if (s.lang && r.original_language !== s.lang) continue;                          // trending: Korean only
        if (s.cc && !(r.origin_country || []).includes(s.cc)) continue;
        if (kind === "tv" && (r.genre_ids || []).some((g) => NOTV.split(",").includes(String(g)))) continue;
        const id = (kind === "movie" ? "wm" : "ws") + r.id;
        if (ids.includes(id)) continue;
        ids.push(id); want.set(id, { kind, id: r.id });
        const d = r.release_date || r.first_air_date;
        if (d && /latest|soon|new$/.test(key)) dates[id] = d;
      }
      if (!j || page >= (j.total_pages || 1)) break;
    }
  }
  lists[key] = ids.slice(0, BIG[key] || MAX);
  console.log(key.padEnd(13), lists[key].length);
}
lists.km_soon.sort((a, b) => (dates[a] || "9").localeCompare(dates[b] || "9"));
lists.kd_soon.sort((a, b) => (dates[a] || "9").localeCompare(dates[b] || "9"));
lists.km_latest.sort((a, b) => (dates[b] || "").localeCompare(dates[a] || ""));

// ---- the titles ---------------------------------------------------------------------------------------------------
const used = [...new Set(Object.values(lists).flat())];
const ep = (x) => x && x.air_date ? { s: x.season_number, e: x.episode_number, d: x.air_date } : null;
const titles = (await pool(used, 8, async (id) => {
  const w = want.get(id), m = w.kind === "movie";
  const d = await tmdb((m ? "/movie/" : "/tv/") + w.id, { append_to_response: "external_ids,credits,videos", include_video_language: "en,ko,null" });
  if (!d) return null;
  const gm = m ? GEN_M : GEN_S, date = (m ? d.release_date : d.first_air_date) || "";
  const t = {
    id, tmdb: d.id, type: m ? "MOVIE" : "SHOW", title: m ? d.title : d.name,
    year: +date.slice(0, 4) || null, desc: (d.overview || "").slice(0, 360),
    votes: d.vote_count || 0, pop: Math.round((d.popularity || 0) * 100) / 100, tmdbr: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null,
    genres: [...new Set((d.genres || []).map((g) => gm[g.id]).filter(Boolean))],
    countries: m ? (d.production_countries || []).map((c) => c.iso_3166_1) : (d.origin_country || []),
    imdb_id: (d.external_ids && d.external_ids.imdb_id) || d.imdb_id || null,
    poster: d.poster_path ? IMG + "w500" + d.poster_path : null,
    backdrop: d.backdrop_path ? IMG + "w1280" + d.backdrop_path : null,
    cast: ((d.credits && d.credits.cast) || []).slice(0, 5).map((c) => c.name),
    dirs: m ? ((d.credits && d.credits.crew) || []).filter((c) => c.job === "Director").slice(0, 2).map((c) => c.name)
      : (d.created_by || []).slice(0, 2).map((c) => c.name),
    avail: [],
  };
  const tr = trailers(d); if (tr.length) t.trl = tr;
  if (!t.countries.length) t.countries = ["KR"];
  const orig = m ? d.original_title : d.original_name;
  if (orig && orig !== t.title) t.otitle = orig;
  const rt = m ? d.runtime : (d.episode_run_time || [])[0];
  if (rt) t.runtime = rt;
  if (date) t.added = date;
  if (!m) {
    t.seasons = d.number_of_seasons || 0; t.eps = d.number_of_episodes || 0;
    const last = ep(d.last_episode_to_air), next = ep(d.next_episode_to_air);
    const st = date > TODAY || (!last && next) ? "upcoming" : d.status === "Ended" ? "ended" : d.status === "Canceled" ? "canceled"
      : next || (last && last.d >= day(-21)) ? "airing" : d.in_production ? "airing" : "ended";
    t.air = { st, n: t.eps };
    if (last) t.air.last = last;
    if (next) t.air.next = next;
  }
  return t.poster ? t : null;
})).filter(Boolean);

// IMDb ratings from Cinemeta (the app shows IMDb scores everywhere; TMDB's own score is kept as tmdbr)
await pool(titles.filter((t) => t.imdb_id), 6, async (t) => {
  const j = await get(CM + "/meta/" + (t.type === "SHOW" ? "series/" : "movie/") + t.imdb_id + ".json", 2);
  const r = j && j.meta && parseFloat(j.meta.imdbRating);
  if (r > 0) t.imdb = r;
});

// new episodes: dramas whose latest episode came out in the last 8 days, newest first
const byId = new Map(titles.map((t) => [t.id, t]));
lists.kd_neweps = titles.filter((t) => t.air && t.air.last && t.air.last.d >= day(-8) && t.air.last.d <= TODAY)
  .sort((a, b) => b.air.last.d.localeCompare(a.air.last.d) || b.pop - a.pop).map((t) => t.id);
for (const id of lists.kd_neweps) dates[id] = byId.get(id).air.last.d;
const have = new Set(titles.map((t) => t.id));
for (const k of Object.keys(lists)) lists[k] = lists[k].filter((id) => have.has(id));
for (const id of Object.keys(dates)) if (!have.has(id)) delete dates[id];

if (titles.length < 300) { console.error("too little came back from TMDB:", titles.length, "titles"); process.exit(1); }
fs.writeFileSync(OUT, JSON.stringify({ v: 1, generated: new Date().toISOString(), source: "TMDB", lists, dates, titles }));
console.log("wrote", OUT, titles.length, "titles (", titles.filter((t) => t.type === "SHOW").length, "dramas ),",
  titles.filter((t) => t.imdb).length, "with IMDb ratings, new episodes:", lists.kd_neweps.length, "|", (fs.statSync(OUT).size / 1024).toFixed(0), "KB");
