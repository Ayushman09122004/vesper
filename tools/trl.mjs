// Which YouTube trailers a title gets, best first. Shared by all the list builders (TMDB's "videos" of a title).
// An English title: official trailers, then teasers. Any other language: first the trailers that can be followed in English
// (TMDB marks uploads made for an English audience "en": their subtitles are in the picture or in YouTube's captions), then
// the home country's own; dubbed ones and those subtitled in some other language come last. The trailer from when the film came
// out goes before anniversary, black-and-white or TV-spot versions, and a series shows its first season (no spoilers).
export const TRV = 3;   // bump it to have every title's trailers chosen anew on the next run

// the video languages to ask TMDB for: English, "no language" and the title's own (or the big ones, when it isn't known yet)
export const vlang = (lang) => "en,null," + (lang && lang !== "xx" ? (lang === "en" ? "xx" : lang) : "ko,ja,zh,fr,es,hi,ta,te,ml,tr,th,it,de");

const SUBS = /\beng(lish)?\W{0,3}(soft|hard)?\W{0,3}sub|\bsubtitled?\b|\bsubbed\b|with (english )?subs|영어\s*자막|英語字幕|英文字幕|[[(]eng(lish)?[\])]/i;
const DUB = /\bdub(s|bed)?\b|\bdoblad|\bdublad|\bVF\b|synchronis/i;
const OTHER = /vostfr|legendado|subtitulad|\bsub\.?\s*(indo|esp|ita|español|thai|viet)|untertitel|sottotitol|altyaz/i;
const LOCKED = /red ?band|restricted|\buncut\b|\b18\+/i;   // age-restricted on YouTube: they don't play inside other apps
const EARLY = /teaser|announce|first look|sneak|making|behind the/i;
const AIDED = /audio[- ]?descri|sign language|\b(bsl|asl)\b/i;
const EXTRA = /anniversary|re-?release|encore|\bspots?\b|b ?& ?w\b|black (and|&) white|critics|review|now (playing|streaming|on|available)|on (digital|dvd|blu-?ray)|blu-?ray|\bdvd\b|imax|fan ?event|recap|vertical|#shorts/i;
const LATER = /\b(season|series|staffel|temporada|saison|part|volume|vol\.?|chapter|cour)\s*([2-9]|1\d|two|three|four|five|six|ii|iii|iv)\b|\bs([2-9]|1\d)\b|(final|last) (season|chapter|episodes|trailer)|시즌\s*[2-9]|第[2-9二三四五]期/i;

export function trailers(d, lang, max) {
  lang = lang || (d && d.original_language) || "en"; const home = lang !== "en", show = !!(d && (d.first_air_date || d.number_of_seasons)), born = Date.parse((d && (d.release_date || d.first_air_date)) || "") || 0;
  const v = ((d && d.videos && d.videos.results) || []).filter((x) => x.site === "YouTube" && /^(Trailer|Teaser)$/.test(x.type) && /^[\w-]{11}$/.test(x.key));
  const score = (x) => {
    const n = x.name || "", en = x.iso_639_1 === "en"; let s = 0;
    if (x.type === "Trailer") s += 24; if (x.official) s += 8; if (en) s += home ? 40 : 4; if (EARLY.test(n)) s -= 6;
    if (x.size && x.size < 720) s -= 7; if (LOCKED.test(n)) s -= 40; if (OTHER.test(n)) s -= 60;
    if (AIDED.test(n)) s -= 80; if (EXTRA.test(n)) s -= 9; if (/official (main |final |international )?trailer|main trailer|theatrical trailer/i.test(n)) s += 3;
    if (show && LATER.test(n)) s -= 14;
    if (born && x.published_at) { const late = (Date.parse(x.published_at) - born) / 864e5; if (late > (show ? 300 : 200) && born > 126e10) s -= 6; }   // (YouTube is from 2005: a film of 2010 has its trailer from 2010)
    if (home) { if (SUBS.test(n) && !OTHER.test(n)) s += 50; if (DUB.test(n)) s -= 70; }
    return s;
  };
  const l = v.map((x) => [score(x), x]).sort((a, b) => b[0] - a[0] || String(b[1].published_at || "").localeCompare(String(a[1].published_at || "")));
  return [...new Set(l.map((x) => x[1].key))].slice(0, max || (home ? 4 : 3));
}
