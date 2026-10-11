import { cleanAnimeName, matches } from "./cover-lookup.server";

// Genre lookup: AniList (batched) -> Jikan fallback. Cached per worker instance.
const cache = new Map<string, string[]>();

async function post(query: string): Promise<any> {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 10000);
  try {
    const r = await fetch("https://graphql.anilist.co", { method: "POST", signal: c.signal, headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query }) });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}

async function jikan(q: string): Promise<string[]> {
  try {
    const r = await fetch(`https://api.jikan.moe/v4/anime?limit=1&q=${encodeURIComponent(q)}`);
    const d = r.ok ? (await r.json())?.data?.[0] : null;
    if (!d || !matches(q, [d.title, d.title_english, ...(d.titles ?? []).map((x: any) => x?.title)])) return [];
    return [...(d.genres ?? []), ...(d.themes ?? [])].map((g: any) => String(g.name));
  } catch { return []; }
}

function normalize(list: string[]): string[] {
  const out = new Set<string>();
  for (const g of list) {
    const k = g.toLowerCase();
    if (k === "isekai" || k.includes("isekai")) out.add("Isekai");
    else out.add(g.replace(/\b\w/g, (m) => m.toUpperCase()));
  }
  return [...out];
}

export async function findGenres(titles: string[]): Promise<Record<string, string[]>> {
  const res: Record<string, string[]> = {};
  const todo = titles.filter((t) => { const c = cache.get(t); if (c) res[t] = c; return !c; });
  for (let i = 0; i < todo.length; i += 20) {
    const chunk = todo.slice(i, i + 20);
    const qs = chunk.map((t) => cleanAnimeName(t));
    const body = qs.map((q, n) => `m${n}:Media(search:${JSON.stringify(q)},type:ANIME){title{romaji english} synonyms genres tags{name rank}}`).join("\n");
    const data = (await post(`query{${body}}`))?.data ?? {};
    await Promise.all(chunk.map(async (t, n) => {
      const m = data[`m${n}`];
      let g: string[] = [];
      if (m && matches(qs[n]!, [m.title?.romaji, m.title?.english, ...(m.synonyms ?? [])])) {
        g = [...(m.genres ?? []), ...(m.tags ?? []).filter((x: any) => x.name === "Isekai" && x.rank >= 50).map((x: any) => x.name)];
      }
      if (!g.length && qs[n]!.length >= 2) g = await jikan(qs[n]!);
      const v = normalize(g);
      cache.set(t, v); res[t] = v;
    }));
  }
  return res;
}
