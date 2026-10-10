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

const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, " ").trim();
const words = (x: string) => new Set(norm(x).split(" ").filter((w) => w.length > 1));
// Only accept a result whose title clearly matches the series name, so the cover always belongs to it.
export function matches(query: string, titles: (string | null | undefined)[]): boolean {
  const q = words(query);
  if (!q.size) return false;
  return titles.some((t) => {
    if (!t) return false;
    if (norm(t) === norm(query)) return true;
    const w = words(t);
    let hit = 0;
    q.forEach((x) => w.has(x) && hit++);
    return hit / q.size >= 0.8 && hit / Math.max(w.size, 1) >= 0.6;
  });
}

async function anilist(q: string): Promise<string | null> {
  const j = await getJson("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: "query($s:String){Media(search:$s,type:ANIME){title{romaji english native} synonyms coverImage{extraLarge large}}}",
      variables: { s: q },
    }),
  });
  const m = j?.data?.Media;
  if (!m || !matches(q, [m.title?.romaji, m.title?.english, ...(m.synonyms ?? [])])) return null;
  const c = m.coverImage;
  return c?.extraLarge || c?.large || null;
}

async function jikan(q: string): Promise<string | null> {
  const j = await getJson(`https://api.jikan.moe/v4/anime?limit=1&q=${encodeURIComponent(q)}`);
  const d = j?.data?.[0];
  if (!d || !matches(q, [d.title, d.title_english, ...(d.titles ?? []).map((t: any) => t?.title)])) return null;
  const i = d.images;
  return i?.webp?.large_image_url || i?.jpg?.large_image_url || i?.jpg?.image_url || null;
}

async function kitsu(q: string): Promise<string | null> {
  const j = await getJson(`https://kitsu.io/api/edge/anime?page[limit]=1&filter[text]=${encodeURIComponent(q)}`, {
    headers: { Accept: "application/vnd.api+json" },
  });
  const at = j?.data?.[0]?.attributes;
  if (!at || !matches(q, [at.canonicalTitle, ...Object.values(at.titles ?? {}), ...(at.abbreviatedTitles ?? [])] as string[])) return null;
  const p = at.posterImage;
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

// Series extras: a pool of related images (for chapter thumbnails) and a synopsis fallback.
const stripHtml = (s: string | null | undefined) =>
  (s ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/\(Source:[^)]*\)|\[Written by[^\]]*\]/gi, "").replace(/\n{3,}/g, "\n\n").trim() || null;

export async function findSeriesExtras(name: string): Promise<{ images: string[]; description: string | null }> {
  const q = cleanAnimeName(name);
  if (q.length < 2) return { images: [], description: null };
  const [al, jk, kt] = await Promise.all([
    getJson("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: "query($s:String){Media(search:$s,type:ANIME){title{romaji english native} synonyms description(asHtml:false) bannerImage coverImage{extraLarge} streamingEpisodes{thumbnail}}}",
        variables: { s: q },
      }),
    }).then((j) => { const m = j?.data?.Media; return m && matches(q, [m.title?.romaji, m.title?.english, ...(m.synonyms ?? [])]) ? m : null; }),
    getJson(`https://api.jikan.moe/v4/anime?limit=1&q=${encodeURIComponent(q)}`).then((j) => {
      const d = j?.data?.[0];
      if (!d || !matches(q, [d.title, d.title_english, ...(d.titles ?? []).map((t: any) => t?.title)])) return null;
      const t = d.trailer?.images;
      return { synopsis: d.synopsis as string | null, pics: [t?.maximum_image_url, t?.large_image_url, d.images?.webp?.large_image_url] };
    }),
    getJson(`https://kitsu.io/api/edge/anime?page[limit]=1&filter[text]=${encodeURIComponent(q)}`, { headers: { Accept: "application/vnd.api+json" } }).then((j) => {
      const at = j?.data?.[0]?.attributes;
      return at && matches(q, [at.canonicalTitle, ...Object.values(at.titles ?? {}), ...(at.abbreviatedTitles ?? [])] as string[]) ? at : null;
    }),
  ]);
  const imgs = [
    ...((al?.streamingEpisodes ?? []) as any[]).map((e) => e?.thumbnail),
    al?.bannerImage, kt?.coverImage?.large, kt?.coverImage?.small,
    ...(jk?.pics ?? []), al?.coverImage?.extraLarge, kt?.posterImage?.large,
  ].filter((u): u is string => typeof u === "string" && /^https:\/\//.test(u));
  return {
    images: [...new Set(imgs)].slice(0, 40),
    description: stripHtml(al?.description) ?? stripHtml(jk?.synopsis) ?? stripHtml(kt?.synopsis),
  };
}

// Full-HD-first poster: queries AniList, Jikan and Kitsu and keeps the largest matching image.
// Kitsu "original" posters are usually the biggest, then AniList extraLarge, then Jikan large.
export async function findHdCover(name: string): Promise<string | null> {
  const q = cleanAnimeName(name);
  if (q.length < 2) return null;
  const [a, j, k] = await Promise.all([anilist(q), jikan(q), kitsu(q)]);
  return [k, a, j].find((u): u is string => !!u && /^https:\/\//.test(u)) ?? null;
}
