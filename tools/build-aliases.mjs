#!/usr/bin/env node
// Other names for Vesper's titles, from TMDB, so search finds a title by any name people use:
// "Shingeki no Kyojin" → Attack on Titan, "La casa de papel" → Money Heist, "Kimetsu no Yaiba" → Demon Slayer.
// Only names in Latin letters are kept (what you can type on the TV keyboard), up to 8 per title.
// Incremental: titles already looked up (in the previous aliases.json) are kept; new ones are asked for, at most
// MAX per run, so the first full pass spreads over a few runs.
//   TMDB_KEY=<v3 key> node tools/build-aliases.mjs <catalog.json> [worldwide.json,famous.json] [old aliases.json] [out=aliases.json]
// l: titles by original language { fr: "id id id", … }, so "French Cinema" holds films made in French, not English
// films that were partly paid for in France.
// Output (v1): { v, generated, l, a: { titleId: ["other name", …] }, t: { titleId: [youtubeKey, …] } }  (official trailers)   (titles with no other names: [] so they aren't asked again)
import fs from "node:fs";
import { trailers, vlang, TRV } from "./trl.mjs";

const KEY = process.env.TMDB_KEY;
if (!KEY) { console.error("TMDB_KEY is not set"); process.exit(1); }
const [CAT, WW, OLD, OUT = "aliases.json"] = process.argv.slice(2);
const MAX = +(process.env.ALIAS_MAX || 4000);
const API = "https://api.themoviedb.org/3";
const read = (f) => { try { return f && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; } catch { return null; } };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function tmdb(path, q = {}) {
  const url = API + path + "?" + new URLSearchParams({ api_key: KEY, ...q });
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (r.status === 429) { await sleep(1500 * (i + 1)); continue; }
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { if (i === 3) return undefined; await sleep(800 * (i + 1)); }
  }
}
async function pool(items, n, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (next < items.length) { const i = next++; await fn(items[i], i); } }));
}
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const latin = (s) => /^[\u0000-ɏḀ-ỿ -⁯\s]+$/.test(s);

const cat = read(CAT), ww = { titles: String(WW || "").split(",").flatMap((f) => (read(f) || {}).titles || []) }, old = read(OLD);
if (!cat || !cat.titles) { console.error("no catalog:", CAT); process.exit(1); }
const A = (old && old.v === 1 && old.a) || {}, V = (old && old.v === 1 && old.t) || {}, L = {};   // other names · official trailers (YouTube keys)
for (const [l, ids] of Object.entries((old && old.v === 1 && old.l) || {})) for (const id of ids.split(" ")) if (id) L[id] = l;
// what to look up: catalog titles (by IMDb id) and worldwide titles (TMDB id known)
const todo = [];
for (const t of cat.titles) if ((!A[t.id] || !V[t.id]) && t.imdb_id) todo.push({ id: t.id, imdb: t.imdb_id, title: t.title, otitle: t.otitle, tv: t.type === "SHOW" });
for (const t of (ww && ww.titles) || []) if (!A[t.id] && t.tmdb) todo.push({ id: t.id, tmdb: t.tmdb, title: t.title, otitle: t.otitle, tv: t.type === "SHOW" });
// most popular first, so the first runs cover what people search for most
const pop = {}; for (const t of cat.titles) pop[t.id] = t.pop || 0; for (const t of (ww && ww.titles) || []) pop[t.id] = t.pop || 0;
todo.sort((a, b) => (pop[b.id] || 0) - (pop[a.id] || 0));
const batch = todo.slice(0, MAX);
console.log("known:", Object.keys(A).length, "to look up:", todo.length, "this run:", batch.length);

let found = 0, failed = 0;
await pool(batch, 8, async (x) => {
  let id = x.tmdb, tv = x.tv, orig = null, lang = null;
  if (!id) {
    const f = await tmdb("/find/" + x.imdb, { external_source: "imdb_id" });
    if (f === undefined) { failed++; return; }                    // network trouble: try again next run
    const r = f && ((tv ? f.tv_results : f.movie_results)[0] || f.tv_results[0] || f.movie_results[0]);
    if (!r) { A[x.id] = []; V[x.id] = []; return; }
    id = r.id; tv = !!r.name && !r.title; orig = r.original_name || r.original_title; lang = r.original_language;
  }
  const d = await tmdb((tv ? "/tv/" : "/movie/") + id, { append_to_response: "alternative_titles,videos", include_video_language: vlang(lang) });
  if (d === undefined) { failed++; return; }
  const j = d && d.alternative_titles; orig = orig || (d && (d.original_name || d.original_title));
  if (!x.tmdb) V[x.id] = trailers(d);   // (worldwide and famous titles bring their own)
  if (d && d.original_language) L[x.id] = d.original_language;
  const names = [orig].concat(((j && (j.results || j.titles)) || []).map((r) => r.title));
  const seen = new Set([norm(x.title), norm(x.otitle)]), out = [];
  for (const n of names) {
    if (!n || !latin(n) || n.length > 70) continue;
    const k = norm(n); if (!k || k.length < 2 || seen.has(k)) continue;
    seen.add(k); out.push(n.trim());
    if (out.length >= 8) break;
  }
  A[x.id] = out; if (out.length) found++;
});

// the original language of titles whose names were known already: one question each
const lt = cat.titles.concat((ww && ww.titles) || []).filter((t) => A[t.id] && L[t.id] === undefined && !t.lang && (t.tmdb || t.imdb_id)).slice(0, 9000);
let gotL = 0;
await pool(lt, 12, async (t) => {
  const tv = t.type === "SHOW", f = await tmdb(t.tmdb ? (tv ? "/tv/" : "/movie/") + t.tmdb : "/find/" + t.imdb_id, t.tmdb ? {} : { external_source: "imdb_id" });
  if (f === undefined) return;
  const r = t.tmdb ? f : f && ((tv ? f.tv_results : f.movie_results)[0] || f.tv_results[0] || f.movie_results[0]);
  L[t.id] = (r && r.original_language) || "xx"; gotL++;
});
console.log("languages asked for:", lt.length, "answered:", gotL);

// trailers of titles whose names were known already, when the rules for choosing them have changed
if (old && old.tv !== TRV) {
  const seen = new Set(batch.map((x) => x.id)), vt = cat.titles.filter((t) => !seen.has(t.id) && A[t.id] && t.imdb_id); let gotV = 0;
  await pool(vt, 12, async (t) => {
    const f = await tmdb("/find/" + t.imdb_id, { external_source: "imdb_id" }), tv = t.type === "SHOW"; if (!f) return;
    const r = (tv ? f.tv_results : f.movie_results)[0] || f.tv_results[0] || f.movie_results[0]; if (!r) return;
    const d = await tmdb((r.name && !r.title ? "/tv/" : "/movie/") + r.id, { append_to_response: "videos", include_video_language: vlang(r.original_language) }); if (!d) return;
    V[t.id] = trailers(d); if (d.original_language) L[t.id] = d.original_language; gotV++;
  });
  console.log("trailers chosen anew:", gotV, "of", vt.length);
}

// drop titles that left both lists, so the file doesn't grow forever
const live = new Set(cat.titles.map((t) => t.id).concat(((ww && ww.titles) || []).map((t) => t.id)));
for (const k of Object.keys(A)) if (!live.has(k)) delete A[k];
const own = new Set(cat.titles.map((t) => t.id)); for (const k of Object.keys(V)) if (!own.has(k)) delete V[k];
const byL = {}; for (const [id, l] of Object.entries(L)) if (live.has(id)) (byL[l] = byL[l] || []).push(id);
fs.writeFileSync(OUT, JSON.stringify({ v: 1, tv: TRV, generated: new Date().toISOString(), l: Object.fromEntries(Object.entries(byL).map(([l, ids]) => [l, ids.join(" ")])), a: A, t: V }));
console.log("languages:", Object.entries(byL).sort((a, b) => b[1].length - a[1].length).slice(0, 24).map(([l, ids]) => l + " " + ids.length).join(", "));
console.log("wrote", OUT, Object.keys(A).length, "titles,", Object.values(A).filter((l) => l.length).length, "with other names;",
  "this run found names for", found, "| network failures", failed, "|", (fs.statSync(OUT).size / 1024).toFixed(0), "KB");
