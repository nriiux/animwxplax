import images from '@/assets/anime-images.json';

export type StaticAnime = {
  title?: string; cover?: string; banner?: string; genres?: string[];
  synopsis?: string | null; score?: number | null; year?: number | null;
};
const manifest = images as { byId: Record<string, StaticAnime>; byUrl: Record<string, string> };

export function staticAnime(id: number | string): StaticAnime | undefined {
  return manifest.byId[String(id)];
}

/** Existing files always win, including covers saved in an older local collection. */
export function localImage(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return manifest.byUrl[url] ?? url;
}

export function animeCover(id: number | string, fallback: string): string {
  return staticAnime(id)?.cover ?? localImage(fallback) ?? fallback;
}

export function animeBanner(id: number | string, fallback?: string | null): string | null {
  return staticAnime(id)?.banner ?? localImage(fallback) ?? null;
}