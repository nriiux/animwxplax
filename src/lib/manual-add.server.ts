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
  const result = await discover(url);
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
