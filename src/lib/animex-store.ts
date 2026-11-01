// Local collection for AnimeX titles: favorites and playback history (episode, minute, date).
import { useSyncExternalStore } from "react";

export type SavedAnime = { slug: string; anilistId: number; title: string; cover: string; savedAt: number };
export type HistoryEntry = { slug: string; anilistId: number; title: string; cover: string; episode: number; position: number; duration: number; updatedAt: number };
type State = { favorites: SavedAnime[]; history: Record<string, HistoryEntry> };

const KEY = "animex-collection";
const EMPTY: State = { favorites: [], history: {} };
const listeners = new Set<() => void>();
let cache: State | null = null;

function read(): State {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    cache = { favorites: Array.isArray(v.favorites) ? v.favorites : [], history: v.history && typeof v.history === "object" ? v.history : {} };
  } catch { cache = EMPTY; }
  return cache!;
}
function write(next: State) {
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full or blocked */ }
  listeners.forEach((l) => l());
}

export function toggleSaved(a: Omit<SavedAnime, "savedAt">) {
  const s = read();
  const has = s.favorites.some((f) => f.anilistId === a.anilistId);
  write({ ...s, favorites: has ? s.favorites.filter((f) => f.anilistId !== a.anilistId) : [{ ...a, savedAt: Date.now() }, ...s.favorites] });
}

export function recordProgress(e: Omit<HistoryEntry, "updatedAt">) {
  const s = read();
  const key = String(e.anilistId);
  const prev = s.history[key];
  // Keep the last known minute when the same episode reports no position (embedded player).
  const position = e.position || (prev && prev.episode === e.episode ? prev.position : 0);
  const duration = e.duration || (prev && prev.episode === e.episode ? prev.duration : 0);
  write({ ...s, history: { ...s.history, [key]: { ...e, position, duration, updatedAt: Date.now() } } });
}

export function clearHistory() { write({ ...read(), history: {} }); }

export function useCollection(): State {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, read, () => EMPTY);
}

/** Clears AnimeX history and cached API/translation data, keeping favorites and settings. */
export function clearLocalCache() {
  clearHistory();
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("av-tr2-") || k === "episode-position") localStorage.removeItem(k);
  } catch { /* ignore */ }
}
