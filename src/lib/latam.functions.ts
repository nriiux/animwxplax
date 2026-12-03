import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type LatamSource = { id: string; label: string; type: "mp4" | "hls"; src: string; lang: "sub" | "dub" };
export type LatamResult = { ok: true; sources: LatamSource[] } | { ok: false; message: string };

const BASE = "https://latamanimeapi.lovable.app";
const idCache = new Map<number, { at: number; id: number }>();
const epCache = new Map<string, { at: number; v: LatamResult }>();

/** LatamAnime: second backup after TioAnime. Streams come through the API's own CORS proxy. */
export const getLatamAnime = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ title: z.string().max(300), anilistId: z.number().int().positive(), episode: z.number().positive() }).parse(d))
  .handler(async ({ data }): Promise<LatamResult> => {
    const key = `${data.anilistId}:${data.episode}`;
    const c = epCache.get(key);
    if (c && Date.now() - c.at < 8 * 60_000) return c.v;
    const { animeAliases, searchAnime, providerJson, SEARCH_BUDGET_MS } = await import("@/lib/provider-search.server");
    const started = Date.now();
    const deadline = started + 24_000;
    const cached = idCache.get(data.anilistId);
    let id = cached && started - cached.at < 6 * 60 * 60_000 ? cached.id : null;
    if (!id) {
      const searchDeadline = started + SEARCH_BUDGET_MS;
      const titles = await animeAliases(data.anilistId, data.title, searchDeadline);
      const found = await searchAnime<{ id: number; title: string; altTitle?: string }>(titles, searchDeadline, async (query) => {
        const res = await providerJson(`${BASE}/api/search?q=${encodeURIComponent(query)}`, searchDeadline);
        return (Array.isArray(res?.data?.results) ? res.data.results : []).filter((item: any) => typeof item?.id === "number");
      }, (item) => [item.title ?? "", item.altTitle ?? ""]);
      id = found?.id ?? null;
      if (id) { if (idCache.size >= 500) idCache.clear(); idCache.set(data.anilistId, { at: Date.now(), id }); }
    }
    if (!id) return { ok: false, message: "LatamAnime no tiene este anime." };
    const ep = await providerJson(`${BASE}/api/anime/${id}/${data.episode}`, deadline, 10_000);
    const streams: any[] = ep?.success ? ep.data?.streams ?? [] : [];
    const out: LatamSource[] = [];
    for (const lang of ["sub", "latino"] as const) {
      const list = streams.filter((s) => s.tag === lang && s.proxyUrl);
      const s = list.find((x) => x.type === "mp4") ?? list[0];
      if (s) out.push({ id: `latam:${lang === "sub" ? "sub" : "dub"}`, label: `LatamAnime · ${lang === "sub" ? "Sub" : "Latino"}`, type: s.type === "hls" ? "hls" : "mp4", src: BASE + s.proxyUrl, lang: lang === "sub" ? "sub" : "dub" });
    }
    const v: LatamResult = out.length ? { ok: true, sources: out } : { ok: false, message: "LatamAnime no tiene este episodio." };
    if (v.ok) epCache.set(key, { at: Date.now(), v });
    else idCache.delete(data.anilistId);
    return v;
  });
