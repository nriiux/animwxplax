import { bestTitleMatch, titleVariants } from "@/lib/anime-titles";

const titlesCache = new Map<number, { at: number; titles: string[] }>();
const titlesPending = new Map<number, Promise<string[]>>();
export const SEARCH_BUDGET_MS = 14_000;
export const SEARCH_REQUEST_MS = 4_000;

export async function providerJson(url: string, deadline: number, ms = SEARCH_REQUEST_MS): Promise<any> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return null;
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(Math.max(1, Math.min(ms, remaining))) });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}

export async function animeAliases(id: number, title: string, deadline: number): Promise<string[]> {
  const cached = titlesCache.get(id);
  if (cached && Date.now() - cached.at < 6 * 60 * 60_000) return [...new Set([title, ...cached.titles].filter(Boolean))];
  let pending = titlesPending.get(id);
  if (!pending) {
    pending = (async () => {
      try {
        const response = await fetch("https://graphql.anilist.co", {
          method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ query: "query($id:Int){Media(id:$id){title{romaji english native} synonyms}}", variables: { id } }),
          signal: AbortSignal.timeout(Math.max(1, Math.min(3_000, deadline - Date.now()))),
        });
        const body: any = response.ok ? await response.json() : null;
        const media = body?.data?.Media;
        const titles: string[] = [media?.title?.romaji, media?.title?.english, media?.title?.native, ...(media?.synonyms ?? [])].filter((t): t is string => typeof t === "string" && Boolean(t.trim()));
        if (titles.length) {
          if (titlesCache.size >= 500) titlesCache.clear();
          titlesCache.set(id, { at: Date.now(), titles });
        }
        return titles;
      } catch { return []; }
      finally { titlesPending.delete(id); }
    })();
    titlesPending.set(id, pending);
  }
  return [...new Set([title, ...await pending].filter(Boolean))];
}

/** Two requests per batch: bounded runtime connections, no cached misses. */
export async function searchAnime<T>(aliases: string[], deadline: number, search: (query: string) => Promise<T[]>, names: (item: T) => string[]): Promise<T | null> {
  const queries = titleVariants(aliases);
  for (let index = 0; index < queries.length && Date.now() < deadline; index += 2) {
    const lists = await Promise.all(queries.slice(index, index + 2).map((query) => search(query)));
    // The same fuzzy result returned for two query variants is not two competing anime.
    const unique = new Map(lists.flat().map((item) => [JSON.stringify(item), item]));
    const match = bestTitleMatch([...unique.values()], aliases, names);
    if (match) return match;
  }
  return null;
}