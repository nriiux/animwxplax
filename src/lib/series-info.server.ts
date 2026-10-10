import { cleanAnimeName, matches } from "./cover-lookup.server";

export type Character = { id: string; name: string; native: string | null; image: string | null; age: string | null; gender: string | null; birthday: string | null; fields: [string, string][]; about: string | null };
export type SeriesInfo = {
  source: "AniList" | "MyAnimeList" | "Kitsu";
  title: string; cover: string | null; description: string | null; genres: string[]; year: number | null;
  format: string | null; status: string | null; episodes: number | null; score: number | null; studio: string | null;
  nextEpisode: { number: number; at: number } | null; nextSeason: { title: string; date: string | null } | null;
  characters: Character[];
};

async function j(url: string, init?: RequestInit): Promise<any> {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 8000);
  try { const r = await fetch(url, { ...init, signal: c.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(t); }
}
const strip = (s?: string | null) => (s ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/~!|!~/g, "").replace(/\(Source:[^)]*\)|\[Written by[^\]]*\]/gi, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\n{3,}/g, "\n\n").trim() || null;

function parseChar(desc: string | null) {
  const fields: [string, string][] = [];
  const rest: string[] = [];
  for (const line of (desc ?? "").split("\n")) {
    const m = line.match(/^\s*(?:__|\*\*)([^_*]{2,30}?):?(?:__|\*\*):?\s*(.+)$/);
    if (m) fields.push([(m[1] ?? "").replace(/:$/, "").trim(), (m[2] ?? "").replace(/__|\*\*/g, "").trim()]); else rest.push(line);
  }
  return { fields: fields.slice(0, 14), about: strip(rest.join("\n").replace(/__|\*\*/g, "")) };
}

const Q = `query($s:String){Media(search:$s,type:ANIME){title{romaji english} synonyms description(asHtml:false) genres seasonYear format status episodes averageScore coverImage{extraLarge}
studios(isMain:true){nodes{name}} nextAiringEpisode{episode airingAt}
relations{edges{relationType node{type status title{romaji} startDate{year month day}}}}
characters(perPage:8,sort:[ROLE,RELEVANCE]){nodes{id name{full native} image{large} age gender dateOfBirth{month day} description(asHtml:false)}}}}`;

async function anilist(q: string): Promise<SeriesInfo | null> {
  const r = await j("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query: Q, variables: { s: q } }) });
  const m = r?.data?.Media;
  if (!m || !matches(q, [m.title?.romaji, m.title?.english, ...(m.synonyms ?? [])])) return null;
  const seq = (m.relations?.edges ?? []).find((e: any) => e.relationType === "SEQUEL" && e.node?.type === "ANIME" && e.node?.status === "NOT_YET_RELEASED");
  const sd = seq?.node?.startDate;
  return {
    source: "AniList", title: m.title?.english || m.title?.romaji, cover: m.coverImage?.extraLarge ?? null, description: strip(m.description),
    genres: m.genres ?? [], year: m.seasonYear ?? null, format: m.format ?? null, status: m.status ?? null, episodes: m.episodes ?? null,
    score: m.averageScore ? m.averageScore / 10 : null, studio: m.studios?.nodes?.[0]?.name ?? null,
    nextEpisode: m.nextAiringEpisode ? { number: m.nextAiringEpisode.episode, at: m.nextAiringEpisode.airingAt * 1000 } : null,
    nextSeason: seq ? { title: seq.node.title?.romaji, date: sd?.year && sd?.month && sd?.day ? `${sd.year}-${String(sd.month).padStart(2, "0")}-${String(sd.day).padStart(2, "0")}` : null } : null,
    characters: (m.characters?.nodes ?? []).map((c: any) => {
      const p = parseChar(c.description);
      return { id: String(c.id), name: c.name?.full, native: c.name?.native ?? null, image: c.image?.large ?? null, age: c.age ?? null, gender: c.gender ?? null,
        birthday: c.dateOfBirth?.month ? `${c.dateOfBirth.day ?? "?"}/${c.dateOfBirth.month}` : null, ...p };
    }),
  };
}

async function jikan(q: string): Promise<SeriesInfo | null> {
  const r = await j(`https://api.jikan.moe/v4/anime?limit=1&q=${encodeURIComponent(q)}`);
  const d = r?.data?.[0];
  if (!d || !matches(q, [d.title, d.title_english, ...(d.titles ?? []).map((t: any) => t?.title)])) return null;
  const ch = await j(`https://api.jikan.moe/v4/anime/${d.mal_id}/characters`);
  const status = d.status === "Finished Airing" ? "FINISHED" : d.status === "Currently Airing" ? "RELEASING" : "NOT_YET_RELEASED";
  return {
    source: "MyAnimeList", title: d.title_english || d.title, cover: d.images?.webp?.large_image_url ?? null, description: strip(d.synopsis),
    genres: (d.genres ?? []).map((g: any) => g.name), year: d.year ?? d.aired?.prop?.from?.year ?? null, format: d.type ?? null, status,
    episodes: d.episodes ?? null, score: d.score ?? null, studio: d.studios?.[0]?.name ?? null, nextEpisode: null, nextSeason: null,
    characters: (ch?.data ?? []).sort((a: any, b: any) => (a.role === "Main" ? 0 : 1) - (b.role === "Main" ? 0 : 1)).slice(0, 8).map((c: any) => ({
      id: `mal${c.character?.mal_id}`, name: c.character?.name, native: null, image: c.character?.images?.webp?.image_url ?? null, age: null, gender: null, birthday: null, fields: [], about: null,
    })),
  };
}

async function kitsu(q: string): Promise<SeriesInfo | null> {
  const r = await j(`https://kitsu.io/api/edge/anime?page[limit]=1&filter[text]=${encodeURIComponent(q)}`, { headers: { Accept: "application/vnd.api+json" } });
  const a = r?.data?.[0]?.attributes;
  if (!a || !matches(q, [a.canonicalTitle, ...Object.values(a.titles ?? {})] as string[])) return null;
  return {
    source: "Kitsu", title: a.canonicalTitle, cover: a.posterImage?.large ?? null, description: strip(a.synopsis), genres: [],
    year: a.startDate ? Number(a.startDate.slice(0, 4)) : null, format: a.subtype ?? null,
    status: a.status === "finished" ? "FINISHED" : a.status === "current" ? "RELEASING" : "NOT_YET_RELEASED",
    episodes: a.episodeCount ?? null, score: a.averageRating ? Number(a.averageRating) / 10 : null, studio: null, nextEpisode: null, nextSeason: null, characters: [],
  };
}

async function jikanChar(name: string): Promise<{ about: string | null; image: string | null }> {
  const r = await j(`https://api.jikan.moe/v4/characters?limit=1&q=${encodeURIComponent(name)}`);
  const c = r?.data?.[0];
  return { about: strip(c?.about), image: c?.images?.jpg?.image_url ?? null };
}
async function kitsuChar(name: string): Promise<string | null> {
  const r = await j(`https://kitsu.io/api/edge/characters?page[limit]=1&filter[name]=${encodeURIComponent(name)}`, { headers: { Accept: "application/vnd.api+json" } });
  return strip(r?.data?.[0]?.attributes?.description);
}

async function fillCharacters(info: SeriesInfo) {
  const need = info.characters.filter((c) => !c.about || c.about.length < 40);
  for (let i = 0; i < need.length; i += 3) {
    await Promise.all(need.slice(i, i + 3).map(async (c) => {
      const jc = await jikanChar(c.name);
      let about = jc.about;
      if (!about) about = await kitsuChar(c.name);
      if (about) {
        const p = parseChar(about.replace(/^(\w[\w ]{1,25}):\s*(.+)$/gm, "__$1:__ $2"));
        for (const f of p.fields) if (!c.fields.some(([k]) => k.toLowerCase() === f[0].toLowerCase())) c.fields.push(f);
        c.about = p.about ?? about;
      }
      if (!c.image) c.image = jc.image;
      if (!c.about) {
        const facts = c.fields.map(([k, v]) => `${k}: ${v}`).join(" · ");
        c.about = `${c.name} es uno de los protagonistas de ${info.title}.${facts ? " " + facts + "." : ""}`;
      }
    }));
  }
}

export async function findSeriesInfo(name: string): Promise<SeriesInfo | null> {
  const q = cleanAnimeName(name);
  if (q.length < 2) return null;
  for (const f of [anilist, jikan, kitsu]) { const r = await f(q); if (r) { if (!r.characters.length && f !== jikan) r.characters = (await jikan(q))?.characters ?? []; await fillCharacters(r); return r; } }
  return null;
}
