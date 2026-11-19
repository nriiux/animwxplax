import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type TioResult = { ok: true; src: string; type: "mp4"; slug: string } | { ok: false; message: string };

const BASE = "https://tioanimeapi.lovable.app";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
// In-memory caches (per worker instance): title -> slug, and resolved episode -> result.
const slugCache = new Map<string, string | null>();
const epCache = new Map<string, { at: number; v: TioResult }>();

/** Lowercase, strip accents/punctuation and season noise so English/romaji/Japanese titles compare equal. */
export function normTitle(s: string) {
  return s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\b(the|tv|hd|sub|espanol|latino)\b/g, " ")
    .replace(/(\d+)(st|nd|rd|th) season/g, "$1").replace(/season|temporada/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

async function json(url: string, ms = 12_000): Promise<any> {
  try {
    const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(ms) });
    return await r.json().catch(() => null);
  } catch { return null; }
}

async function aniTitles(id: number): Promise<string[]> {
  const body = await fetch("https://graphql.anilist.co", {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: "query($id:Int){Media(id:$id){title{romaji english native} synonyms}}", variables: { id } }),
    signal: AbortSignal.timeout(8000),
  }).then((r) => r.json()).catch(() => null);
  const m = body?.data?.Media;
  return m ? [m.title?.romaji, m.title?.english, ...(m.synonyms ?? [])].filter(Boolean) : [];
}

async function findSlug(titles: string[]): Promise<string | null> {
  const wanted = new Set(titles.map(normTitle).filter(Boolean));
  for (const t of titles) {
    const k = normTitle(t);
    if (!k) continue;
    if (slugCache.has(k)) { const c = slugCache.get(k); if (c) return c; continue; }
    const res = await json(`${BASE}/api/search?q=${encodeURIComponent(t)}`);
    const list: any[] = Array.isArray(res?.data) ? res.data : [];
    const hit = list.find((d) => wanted.has(normTitle(String(d.title ?? "")))) ?? list.find((d) => wanted.has(normTitle(String(d.slug ?? "").replace(/-/g, " "))));
    slugCache.set(k, hit?.slug ?? null);
    if (hit?.slug) return hit.slug;
  }
  return null;
}

/** TioAnime backup: match the anime, resolve YourUpload, extract the vidcache MP4 and wrap it in the signed Referer proxy. */
export const getTioAnime = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ title: z.string().max(300), anilistId: z.number().int().positive(), episode: z.number().positive() }).parse(d))
  .handler(async ({ data }): Promise<TioResult> => {
    const key = `${data.anilistId}:${data.episode}`;
    const hit = epCache.get(key);
    if (hit && Date.now() - hit.at < 20 * 60_000) return hit.v;
    const fail = (message: string): TioResult => ({ ok: false, message });
    const titles = [data.title, ...(await aniTitles(data.anilistId))].filter(Boolean);
    const slug = await findSlug([...new Set(titles)]);
    if (!slug) return fail("TioAnime no tiene este anime.");
    const ep = await json(`${BASE}/api/anime/${encodeURIComponent(slug)}/${data.episode}`, 20_000);
    const embed: string | undefined = ep?.data?.embedUrl;
    if (!ep?.success || !embed || !/yourupload\.com/i.test(embed)) return fail("TioAnime no tiene este episodio.");
    let html = "";
    try {
      html = await fetch(embed, { headers: { "User-Agent": UA, Referer: "https://tioanime.com/" }, signal: AbortSignal.timeout(12_000) }).then((r) => (r.ok ? r.text() : ""));
    } catch { /* handled below */ }
    const mp4 = html.match(/file:\s*['"](https?:\/\/[^'"]+\.mp4[^'"]*)['"]/i)?.[1] ?? html.match(/https?:\/\/[^"'\s]*vidcache[^"'\s]*\.mp4/i)?.[0];
    if (!mp4) return fail("El video de TioAnime ya no está disponible.");
    const { encodeHeaders, proxyPath } = await import("@/lib/hls-proxy.server");
    const v: TioResult = { ok: true, type: "mp4", slug, src: await proxyPath(mp4, encodeHeaders({ Referer: "https://www.yourupload.com/", "User-Agent": UA })) };
    epCache.set(key, { at: Date.now(), v });
    return v;
  });
