const BASE = "https://animeav1.ahmedrangel.com/api";

type SearchItem = { title: string; cover: string | null; slug: string; type: string; synopsis?: string | null };
type Related = { title: string; relation: string; slug: string; cover: string | null; start_date?: string | null };
export type AnimeDetail = {
  title: string;
  slug: string;
  type: string;
  cover: string | null;
  synopsis: string | null;
  start_date: string | null;
  episodes: { number: number; slug: string }[];
  related?: Related[] | null;
};
type Embed = { name: string; url: string; type: string };

async function get<T>(path: string, tries = 2): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(BASE + path, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`AnimeAV respondió ${r.status}`);
      const j = (await r.json()) as { success?: boolean; data?: T };
      if (!j.success || !j.data) throw new Error("AnimeAV no devolvió datos");
      return j.data;
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error("AnimeAV no responde");
}

/** "Jujutsu-Kaisen temporada 2" -> "jujutsu kaisen" (API slug untouched). */
export function normalizeQuery(q: string) {
  return q
    .normalize("NFKC")
    .replace(/[-_.:]+/g, " ")
    .replace(/\b(temporada|season|temp|parte|part)\s*\d+\b/gi, " ")
    .replace(/\b\d+(st|nd|rd|th)\s+season\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function searchAnime(q: string): Promise<SearchItem[]> {
  const term = encodeURIComponent(normalizeQuery(q) || q.trim());
  // The documented `q` param currently returns 500; the working param is `query`.
  try {
    return (await get<{ media: SearchItem[] }>(`/search?query=${term}`)).media ?? [];
  } catch {
    return (await get<{ media: SearchItem[] }>(`/search?q=${term}`, 1)).media ?? [];
  }
}

export const getDetail = (slug: string) => get<AnimeDetail>(`/anime/${encodeURIComponent(slug)}`);
export const getEpisode = (slug: string, n: number) => get<{ embeds: Embed[] }>(`/anime/${encodeURIComponent(slug)}/${n}`);

const isTv = (t: string) => /tv/i.test(t);
const SEQ = /secuela|precuela|sequel|prequel/i;

export type SeasonInfo = { slug: string; title: string; cover: string | null; type: string; episodes: number; start: string | null; verified: boolean };
export type Group = { key: string; title: string; cover: string | null; description: string | null; seasons: SeasonInfo[] };

/** Follows real Sequel/Prequel links between TV entries to group a franchise. */
export async function buildGroups(results: SearchItem[]): Promise<Group[]> {
  const cache = new Map<string, Promise<AnimeDetail | null>>();
  let budget = 30;
  const detail = (slug: string) => {
    if (!cache.has(slug)) {
      if (budget-- <= 0) return Promise.resolve(null);
      cache.set(slug, getDetail(slug).catch(() => null));
    }
    return cache.get(slug)!;
  };
  const assigned = new Set<string>();
  const groups: Group[] = [];
  for (const r of results.slice(0, 10)) {
    if (assigned.has(r.slug)) continue;
    const root = await detail(r.slug);
    if (!root) {
      assigned.add(r.slug);
      groups.push({ key: r.slug, title: r.title, cover: r.cover, description: r.synopsis ?? null, seasons: [{ slug: r.slug, title: r.title, cover: r.cover, type: r.type, episodes: 0, start: null, verified: false }] });
      continue;
    }
    const members: AnimeDetail[] = [];
    const queue = [root];
    const seen = new Set([root.slug]);
    while (queue.length) {
      const d = queue.shift()!;
      members.push(d);
      if (!isTv(d.type)) continue; // movies/OVAs don't extend the chain
      for (const rel of d.related ?? []) {
        if (!SEQ.test(rel.relation) || seen.has(rel.slug)) continue;
        seen.add(rel.slug);
        const rd = await detail(rel.slug);
        if (rd && isTv(rd.type) && isTv(root.type)) queue.push(rd);
      }
    }
    members.forEach((m) => assigned.add(m.slug));
    members.sort((a, b) => (a.start_date ?? "9").localeCompare(b.start_date ?? "9"));
    const first = members[0] ?? root;
    groups.push({
      key: first.slug,
      title: first.title,
      cover: first.cover,
      description: first.synopsis,
      seasons: members.map((m) => ({ slug: m.slug, title: m.title, cover: m.cover, type: m.type, episodes: m.episodes?.length ?? 0, start: m.start_date, verified: true })),
    });
  }
  return groups;
}

export function playbackFrom(all: Embed[]) {
  const embeds = all.filter((e) => /byse|mp4upload/i.test(e.name) || /byselapuix|mp4upload/i.test(e.url));
  const sub = embeds.filter((e) => !/dub/i.test(e.type)).map((e) => e.url);
  const dub = embeds.filter((e) => /dub/i.test(e.type)).map((e) => `${e.url}#av-lang=dub`);
  return [...sub, ...dub].filter((u) => /^https?:\/\//.test(u)).slice(0, 30);
}
