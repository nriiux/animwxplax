const BASE = "https://anikotoapi.site";

export type AnikotoItem = { id: number; title: string; alternative: string | null; search?: string; poster: string | null; episodes: number; year: number | null };
export type AnikotoEpisode = { number: number; embed_url?: { sub?: string; dub?: string } | null };

async function get<T>(path: string): Promise<T> {
  const r = await fetch(BASE + path, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Anikoto respondió ${r.status}`);
  const j = (await r.json()) as { ok?: boolean; data?: T; pagination?: { total_pages: number } } & Record<string, unknown>;
  if (!j.ok || !j.data) throw new Error("Anikoto no devolvió datos");
  return Object.assign(j.data as object, { __pages: j.pagination?.total_pages }) as T;
}

const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

type Raw = { id: number; title: string; alternative?: string; titles?: string; native?: string; slug?: string; poster?: string; episodes?: string | number; year?: number };
const toItem = (r: Raw): AnikotoItem => ({ id: r.id, title: r.title, alternative: r.alternative || null, search: fold(`${r.title} ${r.alternative ?? ""} ${r.titles ?? ""} ${r.native ?? ""} ${(r.slug ?? "").replace(/-[a-z0-9]{5}$/, "")}`), poster: r.poster || null, episodes: Number(r.episodes) || 0, year: r.year ?? null });

// The API has no search endpoint: keep an in-memory title index built from /recent-anime pages.
let index: { at: number; items: AnikotoItem[] } | null = null;
let building: Promise<AnikotoItem[]> | null = null;

async function buildIndex(): Promise<AnikotoItem[]> {
  const first = await get<Raw[] & { __pages?: number }>("/recent-anime?page=1&per_page=100");
  const pages = Math.min(first.__pages ?? 1, 200);
  const items = [...first].map(toItem);
  for (let p = 2; p <= pages; p += 15) {
    const batch = await Promise.all(
      Array.from({ length: Math.min(15, pages - p + 1) }, (_, i) => get<Raw[]>(`/recent-anime?page=${p + i}&per_page=100`).catch(() => [] as Raw[])),
    );
    for (const b of batch) items.push(...[...b].map(toItem));
  }
  index = { at: Date.now(), items };
  return items;
}

async function allItems() {
  if (index && Date.now() - index.at < 6 * 3600_000) return index.items;
  building ??= buildIndex().finally(() => { building = null; });
  return building;
}


export async function searchAnikoto(q: string) {
  const query = fold(q);
  const words = query.split(" ").filter(Boolean);
  if (!words.length) return [];
  const items = await allItems();
  const seen = new Set<number>();
  const scored: { it: AnikotoItem; score: number }[] = [];
  for (const it of items) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    const t = it.search ?? fold(`${it.title} ${it.alternative ?? ""}`);
    const tw = t.split(" ");
    const hits = words.filter((w) => tw.some((x) => x.startsWith(w)) || (w.length > 3 && t.includes(w))).length;
    if (hits < Math.max(1, Math.ceil(words.length * 0.75))) continue;
    const title = fold(it.title);
    let score = hits * 10;
    if (title === query) score += 100;
    else if (title.startsWith(query) || t.includes(query)) score += 50;
    score -= title.length / 100;
    scored.push({ it, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 20).map((x) => x.it);
}

export async function getSeries(id: number) {
  return get<{ anime: Raw & { description?: string }; episodes: AnikotoEpisode[] }>(`/series/${id}`);
}
