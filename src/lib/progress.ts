import { useSyncExternalStore } from "react";

export type EpStatus = "watching" | "done";
const KEY = "episode-progress";
const listeners = new Set<() => void>();
let cache: Record<string, EpStatus> | null = null;
const EMPTY: Record<string, EpStatus> = {};

function read(): Record<string, EpStatus> {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    cache = {};
  }
  return cache!;
}

export function setEpStatus(id: string, s: EpStatus) {
  const cur = read();
  if (cur[id] === s || (cur[id] === "done" && s === "watching")) return;
  cache = { ...cur, [id]: s };
  localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach((l) => l());
}

export function useProgress(): Record<string, EpStatus> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => EMPTY,
  );
}
