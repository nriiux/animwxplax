import type { MediaItem } from './animex';

/** Search never waits for optional poster/score enrichment. */
export async function findAnime(term: string, request: typeof fetch = fetch): Promise<MediaItem[]> {
  try {
    const res = await request(`https://animexapi.lovable.app/api/search?q=${encodeURIComponent(term)}`, {
      headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(6_000),
    });
    const body = await res.json();
    const data = body.data ?? body;
    if (!res.ok || body.success === false || !Array.isArray(data.media)) throw new Error('search unavailable');
    if (data.media.length) return data.media;
  } catch { /* The catalog's authoritative AniList ids provide a second search path. */ }

  const res = await request('https://graphql.anilist.co', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    signal: AbortSignal.timeout(6_000),
    body: JSON.stringify({
      query: 'query($search:String){Page(page:1,perPage:30){media(search:$search,type:ANIME,isAdult:false,sort:SEARCH_MATCH){id title{english romaji} coverImage{extraLarge} format status seasonYear}}}',
      variables: { search: term },
    }),
  });
  const body = await res.json();
  if (!res.ok || body.errors || !Array.isArray(body.data?.Page?.media)) {
    throw new Error('No se pudo completar la búsqueda. Inténtalo de nuevo.');
  }
  return body.data.Page.media.map((m: { id: number; title: { english?: string; romaji?: string }; coverImage?: { extraLarge?: string }; format?: string; status?: string; seasonYear?: number }) => {
    const title = m.title.english || m.title.romaji || 'Anime';
    return {
      title, anilistId: m.id,
      slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'anime'}-${m.id}`,
      cover: m.coverImage?.extraLarge ?? '', type: m.format, status: m.status, year: m.seasonYear ?? null,
    } satisfies MediaItem;
  });
}