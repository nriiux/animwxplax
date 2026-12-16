import { queryOptions } from "@tanstack/react-query";
import { getNativeStream } from "@/lib/animex.functions";
import { getTioAnime } from "@/lib/tioanime.functions";
import { getLatamAnime } from "@/lib/latam.functions";
import { getAnimes } from "@/lib/animes.functions";
import { getAniflow } from "@/lib/aniflow.functions";

// Direct playable sources (AnimeX native) and the TioAnime backup, shared so the anime page
// and the "next episode" step can warm them up before the player needs them.
export const nativeQuery = (slug: string, anilistId: number, episode: number) => queryOptions({
  queryKey: ["animex", "native", slug, anilistId, episode],
  queryFn: () => getNativeStream({ data: { slug, anilistId, episode } }),
  // Only playable answers are kept; a "no video" answer is asked again on the next visit.
  staleTime: (q) => (q.state.data?.ok ? 20 * 60_000 : 0),
  gcTime: 30 * 60_000,
  retry: false,
});

export const tioQuery = (title: string, anilistId: number, episode: number) => queryOptions({
  queryKey: ["tioanime", anilistId, episode],
  queryFn: () => getTioAnime({ data: { title, anilistId, episode } }),
  staleTime: 15 * 60_000,
  retry: false,
});

export const latamQuery = (title: string, anilistId: number, episode: number) => queryOptions({
  queryKey: ["latamanime", anilistId, episode],
  queryFn: () => getLatamAnime({ data: { title, anilistId, episode } }),
  staleTime: 6 * 60_000,
  retry: false,
});

export const animesQuery = (anilistId: number, episode: number) => queryOptions({
  queryKey: ["animes", anilistId, episode],
  queryFn: () => getAnimes({ data: { anilistId, episode } }),
  staleTime: 8 * 60_000,
  retry: false,
});

export const aniflowQuery = (anilistId: number, episode: number) => queryOptions({
  queryKey: ["aniflow", anilistId, episode],
  queryFn: () => getAniflow({ data: { anilistId, episode } }),
  staleTime: 4 * 60_000,
  retry: false,
});
