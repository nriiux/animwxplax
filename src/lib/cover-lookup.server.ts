// Looks up a high-quality anime cover by name. Only the cover image is used.
// Priority: AniList -> MyAnimeList (Jikan) -> Kitsu.

const T = 7000;

async function getJson(url: string, init?: RequestInit): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), T);
  try {
    const r = await fetch(url, { ...init, signal: ctrl.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export function cleanAnimeName(name: string): string {
  return name
    .replace(/\s*[-–|:]?\s*(episodio|episode|cap[ií]tulo|cap|ep)\.?\s*\d+.*$/i, "")
    .replace(/\b(sub|latino|castellano|espa[nñ]ol|online|ver|hd)\b/gi, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function anilist(q: string): Promise<string | null> {
  const j = await getJson("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: "query($s:String){Media(search:$s,type:ANIME){coverImage{extraLarge large}}}",
      variables: { s: q },
    }),
  });
  const c = j?.data?.Media?.coverImage;
  return c?.extraLarge || c?.large || null;
}

async function jikan(q: string): Promise<string | null> {
  const j = await getJson(`https://api.jikan.moe/v4/anime?limit=1&q=${encodeURIComponent(q)}`);
  const i = j?.data?.[0]?.images;
  return i?.webp?.large_image_url || i?.jpg?.large_image_url || i?.jpg?.image_url || null;
}

async function kitsu(q: string): Promise<string | null> {
  const j = await getJson(`https://kitsu.io/api/edge/anime?page[limit]=1&filter[text]=${encodeURIComponent(q)}`, {
    headers: { Accept: "application/vnd.api+json" },
  });
  const p = j?.data?.[0]?.attributes?.posterImage;
  return p?.original || p?.large || null;
}

export async function findAnimeCover(name: string): Promise<string | null> {
  const q = cleanAnimeName(name);
  if (q.length < 2) return null;
  for (const fn of [anilist, jikan, kitsu]) {
    const url = await fn(q);
    if (url && /^https:\/\//.test(url)) return url;
  }
  return null;
}

// Hero: a different, larger poster than the one already saved for the series.
// Kitsu "original" posters are usually the highest resolution, then AniList extraLarge, then Jikan.
export async function findHeroCover(name: string, current?: string | null): Promise<string | null> {
  const q = cleanAnimeName(name);
  if (q.length < 2) return null;
  const [a, j, k] = await Promise.all([anilist(q), jikan(q), kitsu(q)]);
  const list = [a, j, k].filter((u): u is string => !!u && /^https:\/\//.test(u));
  return list.find((u) => u !== current) ?? list[0] ?? null;
}
