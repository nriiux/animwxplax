// Client-only speedups: persisted catalog cache, early prefetch and cover preloading.
import { dehydrate, hydrate, type Query, type QueryClient } from "@tanstack/react-query";
import { latestQuery, listQuery, scheduleQuery, type LatestEpisode, type MediaItem } from "./animex";
import { localImage } from "./anime-images";

const KEY = "anivell-qcache-v1";
const MAX_AGE = 24 * 60 * 60_000;

// Stream links carry short-lived tokens, so they are never persisted.
const persistable = (q: Query) =>
  q.state.status === "success" && q.queryKey[0] === "animex" && q.queryKey[1] !== "stream" && q.queryKey[1] !== "native";

const seen = new Set<string>();
/** Downloads and decodes images ahead of time so cards paint instantly. */
export function preloadImages(urls: (string | null | undefined)[]) {
  for (const original of urls) {
    const u = localImage(original);
    if (!u || seen.has(u)) continue;
    seen.add(u);
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.decoding = "async";
    img.src = u;
  }
}

function coversOf(data: unknown): string[] {
  if (!Array.isArray(data)) return [];
  // Portrait covers first: the home rows show them, the wide banner only the desktop hero.
  return (data as (MediaItem & LatestEpisode)[]).flatMap((m) => [m.hdCover || m.cover, m.banner]).filter((u): u is string => Boolean(u));
}

let started = false;
export function startWarmup(qc: QueryClient) {
  if (started || typeof window === "undefined") return;
  started = true;
  // Wait until the page finished hydrating so cached data can't clash with the server HTML.
  const go = () => setTimeout(() => run(qc), 0);
  if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
}

function run(qc: QueryClient) {

  // 1. Restore last session's catalog so posters show without waiting for the network.
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as { t: number; s: unknown };
      if (Date.now() - saved.t < MAX_AGE) hydrate(qc, saved.s as never);
    }
  } catch { /* ignore broken cache */ }

  // 2. Persist successful catalog queries (throttled).
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    timer = undefined;
    try {
      localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), s: dehydrate(qc, { shouldDehydrateQuery: persistable }) }));
    } catch {
      try { localStorage.removeItem(KEY); } catch { /* storage full */ }
    }
  };
  qc.getQueryCache().subscribe((e) => {
    if (e.type === "updated" && e.query.state.status === "success" && persistable(e.query)) {
      preloadImages(coversOf(e.query.state.data));
      if (!timer) timer = setTimeout(save, 1500);
    }
  });

  // 3. Fetch every home row + schedule right away (also while the welcome screen is shown).
  for (const o of [listQuery("trending"), latestQuery, listQuery("popular"), listQuery("top-rated"), scheduleQuery]) {
    void qc.prefetchQuery(o as never);
    preloadImages(coversOf(qc.getQueryData(o.queryKey)));
  }
}
