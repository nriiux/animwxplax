import type { MediaItem } from './animex';
export function orderExplore(items: MediaItem[], order: string): MediaItem[] {
  if (order === 'alphabetical') return [...items].sort((a, b) => a.title.localeCompare(b.title, 'es', { sensitivity: 'base' }));
  if (order === 'newest') return [...items].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  return items;
}
export function addRecentSearch(items: string[], term: string): string[] {
  const clean = term.trim();
  if (clean.length < 3) return items;
  return [clean, ...items.filter(x => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
}
// Personal search history lasts for this browsing session only; never stored remotely.
let recent: string[] = [];
export const sessionSearches = () => recent;
export function setSessionSearches(items: string[]) { recent = items; }
