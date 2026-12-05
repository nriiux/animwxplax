import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type AnimesSource = { id: string; label: string; type: "mp4" | "hls"; src: string; lang: "sub" | "dub" };
export type AnimesResult = { ok: true; sources: AnimesSource[] } | { ok: false; message: string };

// AnimES multi-provider (AnimeAV1, Henaojara, Latanime, TioAnime mirrors) resolved directly by AniList id.
const BASE = "https://pigamer37.alwaysdata.net";
const epCache = new Map<string, { at: number; v: AnimesResult }>();

type Stream = { url?: string; name?: string; behaviorHints?: { proxyHeaders?: { request?: Record<string, string> } } };

function describe(s: Stream) {
  const lines = String(s.name ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const provider = lines[0] ?? "AnimES";
  const server = lines[1] ?? "Video";
  const tag = lines.slice(2).join(" ");
  const dub = /DUB/i.test(tag);
  const castellano = dub && tag.includes("\u{1F1EA}\u{1F1F8}");
  return { provider, server, lang: dub ? ("dub" as const) : ("sub" as const), langLabel: !dub ? "Sub" : castellano ? "Castellano" : "Latino" };
}

/** AnimES backup: direct MP4/HLS links per AniList episode, wrapped in the signed Referer proxy. */
export const getAnimes = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ anilistId: z.number().int().positive(), episode: z.number().positive() }).parse(d))
  .handler(async ({ data }): Promise<AnimesResult> => {
    const key = `${data.anilistId}:${data.episode}`;
    const c = epCache.get(key);
    if (c && Date.now() - c.at < 10 * 60_000) return c.v;
    let body: { streams?: Stream[] } | null = null;
    try {
      // This provider sometimes needs >20s; ready parallel backups still start after 4s.
      const r = await fetch(`${BASE}/stream/series/anilist:${data.anilistId}:${data.episode}.json`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(28_000) });
      body = r.ok ? await r.json() : null;
    } catch { body = null; }
    if (!body) return { ok: false, message: "AnimeAV1 no respondió." };
    const { encodeHeaders, proxyPath } = await import("@/lib/hls-proxy.server");
    const seen = new Set<string>();
    const out: AnimesSource[] = [];
    for (const s of body.streams ?? []) {
      if (!s.url || !/^https?:\/\//i.test(s.url)) continue;
      const type = /\.m3u8(\?|$)/i.test(s.url) ? "hls" : /\.mp4(\?|$)/i.test(s.url) ? "mp4" : null;
      if (!type) continue;
      const d = describe(s);
      const id = `animes:${`${d.provider}-${d.server}-${d.langLabel}`.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, type, lang: d.lang, label: d.langLabel === "Castellano" ? `${d.provider} (${d.server}) · Castellano` : `${d.provider} (${d.server})`, src: await proxyPath(s.url, encodeHeaders(s.behaviorHints?.proxyHeaders?.request)) });
    }
    // Direct MP4 first (fastest start, seekable), then HLS.
    out.sort((a, b) => (a.type === b.type ? 0 : a.type === "mp4" ? -1 : 1));
    const v: AnimesResult = out.length ? { ok: true, sources: out } : { ok: false, message: "AnimeAV1 no tiene este episodio." };
    if (v.ok) epCache.set(key, { at: Date.now(), v });
    return v;
  });
