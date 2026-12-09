import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type TioResult = { ok: true; src: string; type: "mp4"; slug: string } | { ok: false; message: string };

const BASE = "https://tioanimeapi.lovable.app";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
// In-memory caches (per worker instance): title -> slug, and resolved episode -> result.
const slugCache = new Map<number, { at: number; slug: string }>();
const epCache = new Map<string, { at: number; v: TioResult }>();

/** TioAnime backup: match the anime, resolve YourUpload, extract the vidcache MP4 and wrap it in the signed Referer proxy. */
export const getTioAnime = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ title: z.string().max(300), anilistId: z.number().int().positive(), episode: z.number().positive() }).parse(d))
  .handler(async ({ data }): Promise<TioResult> => {
    const key = `${data.anilistId}:${data.episode}`;
    const hit = epCache.get(key);
    if (hit && Date.now() - hit.at < 20 * 60_000) return hit.v;
    const fail = (message: string): TioResult => ({ ok: false, message });
    const { animeAliases, searchAnime, providerJson, SEARCH_BUDGET_MS } = await import("@/lib/provider-search.server");
    const started = Date.now();
    const deadline = started + 30_000;
    const cached = slugCache.get(data.anilistId);
    let slug = cached && started - cached.at < 6 * 60 * 60_000 ? cached.slug : null;
    if (!slug) {
      const searchDeadline = started + SEARCH_BUDGET_MS;
      const all = await animeAliases(data.anilistId, data.title, searchDeadline);
      // TioAnime lists Rōmaji names; AniList returns Rōmaji first among aliases, so search it before the display title.
      const titles = [...new Set([...all.slice(1), all[0] ?? ""].filter(Boolean))];
      const found = await searchAnime<{ title: string; slug: string }>(titles, searchDeadline, async (query) => {
        const res = await providerJson(`${BASE}/api/search?q=${encodeURIComponent(query)}`, searchDeadline);
        return (Array.isArray(res?.data) ? res.data : []).filter((item: any) => typeof item?.slug === "string");
      }, (item) => [item.title ?? "", item.slug.replace(/-/g, " ")]);
      slug = found?.slug ?? null;
      if (slug) { if (slugCache.size >= 500) slugCache.clear(); slugCache.set(data.anilistId, { at: Date.now(), slug }); }
    }
    if (!slug) return fail("TioAnime no tiene este anime.");
    const ep = await providerJson(`${BASE}/api/anime/${encodeURIComponent(slug)}/${data.episode}`, deadline, 9_000);
    const embed: string | undefined = ep?.data?.embedUrl;
    if (!ep?.success || !embed || !/yourupload\.com/i.test(embed)) { slugCache.delete(data.anilistId); return fail("TioAnime no tiene este episodio."); }
    let html = "";
    try {
      if (Date.now() >= deadline) return fail("TioAnime tardó demasiado en responder.");
      html = await fetch(embed, { headers: { "User-Agent": UA, Referer: "https://tioanime.com/" }, signal: AbortSignal.timeout(Math.max(1, Math.min(7_000, deadline - Date.now()))) }).then((r) => (r.ok ? r.text() : ""));
    } catch { /* handled below */ }
    const mp4 = html.match(/file:\s*['"](https?:\/\/[^'"]+\.mp4[^'"]*)['"]/i)?.[1] ?? html.match(/https?:\/\/[^"'\s]*vidcache[^"'\s]*\.mp4/i)?.[0];
    if (!mp4) return fail("El video de TioAnime ya no está disponible.");
    const { encodeHeaders, proxyPath } = await import("@/lib/hls-proxy.server");
    const v: TioResult = { ok: true, type: "mp4", slug, src: await proxyPath(mp4, encodeHeaders({ Referer: "https://www.yourupload.com/", "User-Agent": UA })) };
    epCache.set(key, { at: Date.now(), v });
    return v;
  });
