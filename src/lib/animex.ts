// Central client for the AnimeX REST API (https://animexapi.lovable.app).
// Every AnimeX request in the app goes through animexGet so errors are handled the same way.
import { queryOptions, infiniteQueryOptions } from "@tanstack/react-query";
import { animeBanner, animeCover, staticAnime } from "./anime-images";
import { getAnimeSearch } from './anime-search.functions';

export const ANIMEX_BASE = "https://animexapi.lovable.app";
export const SERVERS = ["koto", "anmx", "zoro", "nero", "yuki", "loli", "zen"] as const;
export type ServerId = (typeof SERVERS)[number];

export class AnimexError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function animexGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${ANIMEX_BASE}${path}`, { signal: signal ?? null, headers: { Accept: "application/json" } });
  } catch {
    throw new AnimexError("No se pudo conectar con el servidor. Revisa tu conexión.", 0);
  }
  const text = await res.text();
  let body: any = null;
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  if (!body) throw new AnimexError(res.ok ? "Respuesta no válida del servidor." : "Este contenido no está disponible.", res.status || 502);
  if (!res.ok || body.success === false || body.error === true) {
    throw new AnimexError(String(body.message ?? body.data?.error ?? "Error inesperado del servidor."), res.status);
  }
  return localizeImages(body.data ?? body) as T;
}

function localizeImages(value: any): any {
  if (Array.isArray(value)) return value.map(localizeImages);
  if (!value || typeof value !== "object") return value;
  const result = Object.fromEntries(Object.entries(value).map(([key, child]) => [key, typeof child === "object" ? localizeImages(child) : child]));
  const id = value.anilistId;
  if (id) {
    if (value.cover) result['cover'] = animeCover(id, value.cover);
    const local = staticAnime(id);
    if (local?.cover) result['hdCover'] = local.cover;
    if (local?.banner) result['banner'] = local.banner;
  }
  return result;
}

// ---------- Types ----------
export type MediaItem = {
  title: string; slug: string; anilistId: number; cover: string;
  type?: string | undefined; status?: string | undefined; year?: number | null;
  banner?: string | null; synopsis?: string | null; score?: number | null; hdCover?: string | null;
  genres?: string[];
};
export type MediaPage = { currentPage: number; hasNextPage: boolean; media: MediaItem[] };
export type LatestEpisode = {
  animeTitle: string; slug: string; anilistId: number; episode: number; cover: string;
  thumbnail?: string; timeAgo?: string; hasSub?: boolean; hasDub?: boolean;
  banner?: string | null; hdCover?: string | null;
};

/** Latest episodes show the anime's vertical cover (portrait poster) first. */
export function latestEpisodeImage(episode: Pick<LatestEpisode, "banner" | "thumbnail" | "hdCover" | "cover">): string {
  return episode.hdCover || episode.cover || episode.thumbnail || episode.banner || "";
}

/** "7 hours ago" -> "hace 7 h"; unknown formats pass through. */
export function spanishAgo(t?: string): string | undefined {
  if (!t) return t;
  const m = /^(\d+)\s*(second|minute|hour|day|week|month|year)s?\s+ago$/i.exec(t.trim());
  if (!m) return t;
  const unit: Record<string, string> = { second: "s", minute: "min", hour: "h", day: "d", week: "sem", month: "mes", year: "a" };
  return `hace ${m[1]} ${unit[m[2]!.toLowerCase()]}`;
}
export type ScheduleDay = { day: string; date: string; items: { title: string; slug: string; anilistId: number; cover: string; airingAt: number; airingTime?: string; episode: number }[] };
export type Episode = { number: number; slug: string; title?: string | null; image?: string | null; hasSub?: boolean; hasDub?: boolean; airDate?: string | null };
export type AnimeDetail = {
  title: string; status: string; rating?: number | null; type?: string; cover: string; banner?: string | null;
  synopsis?: string | null; genres?: string[]; year?: number | null; anilistId: number; seasons?: number | null;
  next_airing_episode?: { episode: number; airingAt: number } | null; episodes: Episode[];
  related?: { relation: string; title: string; slug: string; anilistId: number; cover?: string; format?: string }[];
};
export type Embed = {
  name: string; providerId: string; language: string; url: string; type: string;
  headers?: Record<string, string>; subtitles?: { label: string; lang: string; url: string }[]; default?: boolean;
};
export type StreamData = { title?: string; number: number; anilistId: number; embeds: Embed[] };

// ---------- AniList enrichment (HD banners, scores, synopsis) ----------
type AniInfo = { banner: string | null; cover: string | null; score: number | null; synopsis: string | null; year: number | null; format: string | null };
const aniCache = new Map<number, AniInfo>();

export async function aniListInfo(ids: number[]): Promise<Map<number, AniInfo>> {
  for (const id of ids) {
    const local = staticAnime(id);
    if (local?.cover && !aniCache.has(id)) aniCache.set(id, { banner: local.banner ?? null, cover: local.cover, score: local.score ?? null, synopsis: local.synopsis ?? null, year: local.year ?? null, format: null });
  }
  const missing = [...new Set(ids)].filter((id) => !aniCache.has(id));
  if (missing.length) {
    try {
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          query: "query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){id bannerImage coverImage{extraLarge} averageScore description(asHtml:false) seasonYear format}}}",
          variables: { ids: missing.slice(0, 50) },
        }),
      });
      const j = await res.json();
      for (const m of j?.data?.Page?.media ?? []) {
        aniCache.set(m.id, {
          banner: m.bannerImage ?? null, cover: m.coverImage?.extraLarge ?? null, score: m.averageScore ?? null,
          synopsis: m.description ? String(m.description).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() : null,
          year: m.seasonYear ?? null, format: m.format ?? null,
        });
      }
    } catch { /* enrichment is optional */ }
  }
  return new Map(ids.map((id) => [id, aniCache.get(id)!] as const).filter(([, v]) => v));
}

async function enrich(items: MediaItem[]): Promise<MediaItem[]> {
  const info = await aniListInfo(items.map((m) => m.anilistId));
  return items.map((m) => {
    const a = info.get(m.anilistId);
    const local = staticAnime(m.anilistId);
    return a ? { ...m, cover: animeCover(m.anilistId, m.cover), banner: animeBanner(m.anilistId, a.banner), score: a.score, synopsis: a.synopsis, year: m.year ?? a.year, type: m.type ?? a.format ?? undefined, hdCover: animeCover(m.anilistId, a.cover || m.cover), genres: local?.genres ?? m.genres ?? [] } : m;
  });
}

// ---------- Filter search (by-filter, with AniList fallback) ----------
export type FilterParams = { genres?: string | undefined; year?: string | undefined; season?: string | undefined; status?: string | undefined; sort?: string | undefined; page: number };

export function filterQueryString(p: FilterParams) {
  const q = new URLSearchParams();
  for (const k of ["genres", "year", "season", "status", "sort"] as const) if (p[k]) q.set(k, p[k]!);
  q.set("page", String(p.page));
  return q.toString();
}

async function aniListFilter(p: FilterParams): Promise<MediaPage> {
  const vars: Record<string, unknown> = { page: p.page, sort: [p.sort || "POPULARITY_DESC"] };
  if (p.genres) vars['genre'] = p.genres;
  if (p.year) vars['year'] = Number(p.year);
  if (p.season) vars['season'] = p.season;
  if (p.status) vars['status'] = p.status;
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: "query($page:Int,$sort:[MediaSort],$genre:String,$year:Int,$season:MediaSeason,$status:MediaStatus){Page(page:$page,perPage:24){pageInfo{hasNextPage currentPage} media(type:ANIME,isAdult:false,sort:$sort,genre:$genre,seasonYear:$year,season:$season,status:$status){id title{romaji english} coverImage{extraLarge} format status seasonYear averageScore}}}",
      variables: vars,
    }),
  });
  if (!res.ok) throw new AnimexError("No se pudieron cargar los filtros. Inténtalo de nuevo.", res.status);
  const j = await res.json();
  const page = j?.data?.Page;
  return {
    currentPage: page?.pageInfo?.currentPage ?? p.page,
    hasNextPage: !!page?.pageInfo?.hasNextPage,
    media: (page?.media ?? []).map((m: any) => {
      const title = m.title?.english || m.title?.romaji || "Anime";
      return {
        title, anilistId: m.id, cover: m.coverImage?.extraLarge ?? "", type: m.format ?? undefined, status: m.status,
        year: m.seasonYear ?? null, score: m.averageScore ?? null,
        // AnimeX resolves detail pages by the trailing AniList id.
        slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "anime"}-${m.id}`,
      } satisfies MediaItem;
    }),
  };
}

const FILTER_ORDER: Record<string, string> = { POPULARITY_DESC: "popular", SCORE_DESC: "score", TRENDING_DESC: "default" };

/** AnimeX by-filter is a POST: filters go in the JSON body, order/page in the query. */
async function animexFilterPost(p: FilterParams): Promise<MediaPage> {
  const body: Record<string, unknown> = {};
  if (p.genres) body['genres'] = [p.genres];
  if (p.year) body['year'] = Number(p.year);
  if (p.season) body['season'] = p.season;
  if (p.status) body['statuses'] = [p.status];
  const qs = new URLSearchParams({ order: FILTER_ORDER[p.sort ?? ""] ?? "popular", page: String(p.page) });
  let res: Response;
  try {
    res = await fetch(`${ANIMEX_BASE}/api/search/by-filter?${qs}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AnimexError("No se pudo conectar con el servidor. Revisa tu conexión.", 0);
  }
  const j = await res.json().catch(() => null);
  if (!res.ok || !j || j.success === false || j.error === true) throw new AnimexError(String(j?.message ?? "Error del filtro."), res.status);
  const d = j.data ?? j;
  return { currentPage: d.currentPage ?? p.page, hasNextPage: !!d.hasNextPage, media: d.media ?? [] };
}

export async function animexFilter(p: FilterParams): Promise<MediaPage> {
  try {
    return localizeImages(await animexFilterPost(p));
  } catch {
    // If AnimeX filter fails, AniList returns the same catalog ids.
    return localizeImages(await aniListFilter(p));
  }
}

// ---------- Query options ----------
export const listQuery = (list: "trending" | "popular" | "top-rated") => queryOptions({
  queryKey: ["animex", "list", list],
  queryFn: async ({ signal }) => {
    const page = await animexGet<MediaPage>(`/api/list/${list}?p=1`, signal);
    return enrich(list === "trending" ? page.media.slice(0, 5) : page.media);
  },
  staleTime: 10 * 60_000,
});

export const latestQuery = queryOptions({
  queryKey: ["animex", "latest", "hd"],
  queryFn: async ({ signal }) => {
    const list = await animexGet<LatestEpisode[]>("/api/list/latest-episodes", signal);
    // AnimeX sends tiny portrait covers; swap in the AniList HD cover (and the wide banner for the desktop hero).
    const info = await aniListInfo(list.map((e) => e.anilistId));
    return list.map((e) => {
      const a = info.get(e.anilistId);
      return { ...e, banner: e.banner || a?.banner || null, hdCover: e.hdCover || a?.cover || null, timeAgo: spanishAgo(e.timeAgo) };
    });
  },
  staleTime: 5 * 60_000,
});

export const scheduleQuery = queryOptions({
  queryKey: ["animex", "schedule"],
  queryFn: ({ signal }) => animexGet<ScheduleDay[]>("/api/schedule", signal),
  staleTime: 15 * 60_000,
});

export const animeQuery = (slug: string) => queryOptions({
  queryKey: ["animex", "anime", slug],
  queryFn: ({ signal }) => animexGet<AnimeDetail>(`/api/anime/${encodeURIComponent(slug)}`, signal),
  staleTime: 10 * 60_000,
});

export const streamQuery = (slug: string, anilistId: number, episode: number) => queryOptions({
  queryKey: ["animex", "stream", slug, anilistId, episode],
  queryFn: ({ signal }) => animexGet<StreamData>(`/api/anime/${encodeURIComponent(slug)}/${anilistId}/${episode}`, signal),
  staleTime: 5 * 60_000,
  retry: (n, e) => !(e instanceof AnimexError && e.status === 404) && n < 2,
});

export const searchQuery = (q: string) => queryOptions({
  queryKey: ["animex", "search", "v2", q.trim()],
  queryFn: async ({ signal }) => {
    const items = await getAnimeSearch({ data: { term: q.trim() }, signal });
    return localizeImages(items) as MediaItem[];
  },
  enabled: q.trim().length >= 3,
  retry: false,
  staleTime: 5 * 60_000,
});

export const filterInfinite = (p: Omit<FilterParams, "page">) => infiniteQueryOptions({
  queryKey: ["animex", "filter", p],
  queryFn: ({ pageParam }) => animexFilter({ ...p, page: pageParam }),
  initialPageParam: 1,
  getNextPageParam: (last) => (last.hasNextPage ? last.currentPage + 1 : undefined),
  staleTime: 10 * 60_000,
});

export function embedUrl(slug: string, anilistId: number, episode: number, provider?: string, lang?: string) {
  const base = `${ANIMEX_BASE}/embed/${encodeURIComponent(slug)}/${anilistId}/${episode}`;
  return provider ? `${base}?provider=${encodeURIComponent(provider)}&lang=${encodeURIComponent(lang ?? "sub")}` : base;
}

/** Picks the server/language to play: preferred server first, then the API's default embed. */
export function pickEmbed(embeds: Embed[], preferred: string, lang?: string): Embed | undefined {
  const pool = lang ? embeds.filter((e) => e.language === lang) : embeds;
  const list = pool.length ? pool : embeds;
  return list.find((e) => e.providerId.toLowerCase() === preferred.toLowerCase())
    ?? list.find((e) => e.default) ?? list[0];
}

export function isSpanishSub(s: { label?: string; lang?: string }) {
  return /(^|[^a-z])(es|spa|spanish|español|espanol|castellano|latino)([^a-z]|$)/i.test(`${s.lang ?? ""} ${s.label ?? ""}`);
}

export const STATUS_LABEL: Record<string, string> = {
  RELEASING: "En emisión", FINISHED: "Finalizado", NOT_YET_RELEASED: "Próximamente", CANCELLED: "Cancelado", HIATUS: "En pausa",
};
