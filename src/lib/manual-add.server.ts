import { chapterNumber } from "./chapter-number";
import { discover } from "./discovery.server";
import type { DiscoveredEpisode } from "./discovery-types";

/** Season from a URL slug such as ".../jujutsu-kaisen-2-episodio-1/" or "season-3". */
export function seasonFromUrl(url: string): number | null {
  const path = decodeURIComponent(url.replace(/[?#].*$/, "")).toLowerCase();
  const explicit = /(?:temporada|season|\bs)[\s._-]*(\d{1,2})(?!\d)/.exec(path);
  if (explicit) return Number(explicit[1]);
  const slug = /-(\d{1,2})(?:nd|rd|th|st)?-(?:episodio|episode|capitulo|cap|ep)-\d/.exec(path);
  if (slug) return Number(slug[1]);
  return null;
}

/** Scans one URL and returns its chapters, all assigned to the right season. */
export async function manualEpisodes(url: string, forcedSeason: number | null): Promise<DiscoveredEpisode[]> {
  const urlSeason = forcedSeason ?? seasonFromUrl(url);
  const result = await discover(url, undefined, { expand: false });
  let eps = result.contents.flatMap((c) => c.episodes);
  // Episode page: keep the episode matching this URL when present.
  const self = eps.filter((e) => e.url && e.url.replace(/\/+$/, "") === url.replace(/\/+$/, ""));
  if (/episodio|episode|capitulo|\/ep\//i.test(url) && self.length) eps = self;
  if (!eps.length) {
    const playback = result.contents.flatMap((c) => c.episodes.flatMap((e) => e.playback));
    eps = [{ key: url, season: null, number: null, title: null, url, playback }];
  }
  const seen = new Set<string>();
  const out: DiscoveredEpisode[] = [];
  eps.forEach((e, i) => {
    const season = urlSeason ?? e.season ?? (e.url ? seasonFromUrl(e.url) : null) ?? 1;
    const n = chapterNumber({ number: e.number, title: e.title, url: e.url, stable_key: e.key }, i);
    const key = `s${season}e${n}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ ...e, key, season, number: n });
  });
  return out;
}

/** Replaces the last chapter number in the URL path with each number 1..count. */
export function patternUrls(url: string, count: number): { n: number; url: string }[] {
  const u = new URL(url);
  const re = /(\d{1,4})(?!.*\d)/;
  if (!re.test(u.pathname)) throw new Error("No chapter number found in the URL");
  return Array.from({ length: count }, (_, i) => {
    const c = new URL(u.toString());
    c.pathname = u.pathname.replace(re, String(i + 1));
    return { n: i + 1, url: c.toString() };
  });
}

/** Scans every generated chapter URL (skipping ones already stored with video). */
export async function patternEpisodes(url: string, season: number, count: number, skip: Set<number>) {
  const list = patternUrls(url, count).filter((x) => !skip.has(x.n));
  const out: DiscoveredEpisode[] = [];
  const failed: number[] = [];
  let i = 0;
  const worker = async () => {
    while (i < list.length) {
      const { n, url: link } = list[i++]!;
      try {
        const eps = await manualEpisodes(link, season);
        const match = eps.find((e) => e.number === n) ?? eps[0];
        const playback = match?.playback ?? [];
        out.push({ key: `s${season}e${n}`, season, number: n, title: null, url: link, playback });
        if (!playback.length) failed.push(n);
      } catch {
        failed.push(n);
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return { episodes: out.sort((a, b) => (a.number ?? 0) - (b.number ?? 0)), failed: failed.sort((a, b) => a - b) };
}

const EP_RE = /^(.*\/)?([^/]+?)(?:-(\d{1,2}))?-(episodio|episode|capitulo|cap|ep)-(\d{1,4})(\/?)$/i;

const EP_PARAMS = ["ep", "episode", "episodio", "e", "ep_num", "epnum", "chapter", "capitulo", "cap", "number", "n"];
const SEASON_PARAMS = ["season", "temporada", "s", "ss"];

/** Splits an episode URL into series slug, season and chapter number. Supports
 *  slugs (…-episodio-1/), query params (?ep=1, ?episode=1&season=2) and
 *  path segments (/episode/1, /ep-1, /watch/slug/1). */
export function parseEpisodeUrl(url: string) {
  const u = new URL(url);
  const m = EP_RE.exec(u.pathname);
  if (m) {
    const [, dir = "/", base, s, word, n, slash] = m;
    const build = (season: number, ep: number) => {
      const c = new URL(u.toString());
      c.search = ""; c.hash = "";
      c.pathname = `${dir}${base}${season > 1 ? `-${season}` : ""}-${word}-${ep}${slash}`;
      return c.toString();
    };
    return { base: base!, season: s ? Number(s) : 1, number: Number(n), build };
  }
  const segs = u.pathname.split("/").filter(Boolean);
  // Query-param style: ?ep=1
  const epKey = EP_PARAMS.find((k) => /^\d{1,4}$/.test(u.searchParams.get(k) ?? ""));
  if (epKey) {
    const sKey = SEASON_PARAMS.find((k) => /^\d{1,2}$/.test(u.searchParams.get(k) ?? ""));
    const base = segs[segs.length - 1] ?? u.hostname;
    const build = (season: number, ep: number) => {
      const c = new URL(u.toString());
      c.hash = "";
      c.searchParams.set(epKey, String(ep));
      if (sKey) c.searchParams.set(sKey, String(season));
      return c.toString();
    };
    return { base, season: sKey ? Number(u.searchParams.get(sKey)) : 1, number: Number(u.searchParams.get(epKey)), build };
  }
  // Path style: last numeric token in path (…/episode/3, …/ep-3, …/slug/3)
  const re = /(\d{1,4})(?!.*\d)/;
  const nm = re.exec(u.pathname);
  if (nm && segs.length) {
    const idx = segs.findIndex((s) => re.test(s) && segs.slice(segs.indexOf(s) + 1).every((x) => !/\d/.test(x)));
    const prev = segs.slice(0, Math.max(idx, 1)).filter((s) => !/^(anime|watch|ver|episode|episodio|ep|cap|capitulo|series|serie|video)$/i.test(s));
    const base = (prev[prev.length - 1] ?? segs[0]!).replace(/[-_]?(episode|episodio|ep|cap|capitulo)[-_]?\d*$/i, "") || u.hostname;
    const sm = /(?:season|temporada|s)[-_]?(\d{1,2})(?!\d)/i.exec(u.pathname);
    const build = (season: number, ep: number) => {
      const c = new URL(u.toString());
      c.hash = "";
      let p = u.pathname.replace(re, String(ep));
      if (sm) p = p.replace(sm[0], sm[0].replace(sm[1]!, String(season)));
      c.pathname = p;
      return c.toString();
    };
    return { base, season: sm ? Number(sm[1]) : 1, number: Number(nm[1]), build };
  }
  return null;
}

async function scanOne(link: string, season: number, n: number): Promise<DiscoveredEpisode | null> {
  try {
    const eps = await manualEpisodes(link, season);
    const match = eps.find((e) => e.number === n) ?? eps[0];
    if (!match?.playback.length) return null;
    return { key: `s${season}e${n}`, season, number: n, title: null, url: link, playback: match.playback };
  } catch {
    return null;
  }
}

/** Scans only this series: chapters from the pasted one onward, then following seasons. */
export async function followEpisodes(url: string, skip: Set<string>, budget = 80) {
  const p = parseEpisodeUrl(url);
  if (!p) throw new Error("The URL must be an episode link like …-episodio-1/");
  const out: DiscoveredEpisode[] = [];
  let scanned = 0;
  let season = p.season;
  let start = p.number;
  let truncated = false;
  while (season <= 30) {
    let n = start;
    let misses = 0;
    let found = 0;
    while (misses < 2) {
      if (scanned >= budget) { truncated = true; break; }
      const batch = Array.from({ length: 4 }, (_, i) => n + i);
      n += 4;
      const todo = batch.filter((x) => !skip.has(`s${season}e${x}`));
      scanned += todo.length;
      const res = await Promise.all(todo.map((x) => scanOne(p.build(season, x), season, x)));
      for (const x of batch) {
        if (skip.has(`s${season}e${x}`)) { misses = 0; found++; continue; }
        const r = res[todo.indexOf(x)];
        if (r) { out.push(r); misses = 0; found++; } else misses++;
        if (misses >= 2) break;
      }
    }
    if (truncated || !found) break;
    season++;
    start = 1;
  }
  return { base: p.base, episodes: out, truncated };
}
