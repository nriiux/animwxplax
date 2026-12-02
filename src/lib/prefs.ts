import { useSyncExternalStore } from "react";

export type Prefs = { autoplay: boolean; autoNext: boolean; reduceMotion: boolean; ultraSmooth: boolean; notify: boolean; lang: string; accent: string; playerMode: "embed" | "native"; server: string; player: "zen" | "web"; subFont: string; subSize: "md" | "lg"; autoSkip: boolean; fit: "contain" | "cover" | "fill"; subColor: "white" | "yellow" | "cyan" | "lime"; subShadow: "none" | "soft" | "strong" | "outline"; subBox: "none" | "soft" | "solid"; serverPick: string; lastServer: string; webServer: string; subBg: "shadow" | "outline" | "box"; subPos: "low" | "high"; dataSaver: boolean; subScale: number; subWeight: "500" | "700" | "900"; subHue: string; subCaps: boolean };
const DEFAULTS: Prefs = { autoplay: true, autoNext: true, reduceMotion: false, ultraSmooth: false, notify: false, lang: "es", accent: "red", playerMode: "embed", server: "koto", player: "zen", subFont: "sans", subSize: "md", autoSkip: false, fit: "contain", subColor: "white", subShadow: "soft", subBox: "none", serverPick: "", lastServer: "", webServer: "", subBg: "shadow", subPos: "low", dataSaver: false, subScale: 1, subWeight: "700", subHue: "", subCaps: false };
const KEY = "video-prefs";
const listeners = new Set<() => void>();
let cache: Prefs | null = null;

export function readPrefs(): Prefs { return read(); }
function read(): Prefs {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    cache = DEFAULTS;
  }
  return cache!;
}

export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
  cache = { ...read(), [k]: v };
  localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach((l) => l());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => DEFAULTS,
  );
}
