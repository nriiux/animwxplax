import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type AniflowSource = { id: string; label: string; type: "hls"; src: string; lang: "sub"; subtitles: { label: string; src: string }[] };
export type AniflowResult = { ok: true; sources: AniflowSource[] } | { ok: false; message: string };

const BASE = "https://api.aniflow.cc";
const cache = new Map<string, { at: number; v: AniflowResult }>();

const isSpanish = (s: any) => /^(es|spa)/i.test(String(s?.language ?? "")) || /span|españ/i.test(String(s?.label ?? s?.language ?? ""));

/** Fetches a WebVTT file server-side and inlines it, since the subtitle hosts reject browser origins. */
async function inlineVtt(urls: string[]): Promise<string | null> {
  for (const url of urls) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(6_000) });
      if (!r.ok) continue;
      const text = await r.text();
      if (!text.startsWith("WEBVTT")) continue;
      return `data:text/vtt;charset=utf-8,${encodeURIComponent(text)}`;
    } catch { /* try next */ }
  }
  return null;
}

/** AniFlow: primary server. Only Spanish-subtitled streams are kept; its dubs are English-only and are discarded. */
export const getAniflow = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ anilistId: z.number().int().positive(), episode: z.number().positive() }).parse(d))
  .handler(async ({ data }): Promise<AniflowResult> => {
    const key = `${data.anilistId}:${data.episode}`;
    const c = cache.get(key);
    if (c && Date.now() - c.at < 4 * 60_000) return c.v;
    let json: any = null;
    try {
      const r = await fetch(`${BASE}/api/anime/play?anilistId=${data.anilistId}&episode=${data.episode}&audio=es`, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
      if (r.ok) json = await r.json();
    } catch { json = null; }
    if (!json?.success) return { ok: false, message: "AniFlow no respondió." };
    const servers: any[] = (Array.isArray(json.allServers) ? json.allServers : []).filter((s: any) => s?.type === "SUB" && (s.m3u8 || s.videoUrl));
    const picked = await Promise.all(servers.map(async (s) => {
      const sub = (Array.isArray(s.subtitles) ? s.subtitles : []).find(isSpanish);
      if (!sub) return null;
      const rel = sub.url ?? sub.subtitleUrl;
      const vtt = await inlineVtt([sub.direct_url, rel && (rel.startsWith("http") ? rel : BASE + rel)].filter(Boolean));
      if (!vtt) return null;
      const path: string = s.m3u8 ?? s.videoUrl;
      const name = String(s.server ?? "AniFlow").replace(/\s*sub$/i, "");
      const slug = String(s.id ?? name).toLowerCase().replace(/[^a-z0-9-]/g, "");
      return { id: `aniflow:${slug}`, label: `AniFlow ${name} · Sub`, type: "hls" as const, src: path.startsWith("http") ? path : BASE + path, lang: "sub" as const, subtitles: [{ label: "Español", src: vtt }] };
    }));
    const sources = picked.filter((x): x is AniflowSource => !!x);
    const v: AniflowResult = sources.length ? { ok: true, sources } : { ok: false, message: "AniFlow no tiene subtítulos en español para este episodio." };
    if (v.ok) { if (cache.size >= 300) cache.clear(); cache.set(key, { at: Date.now(), v }); }
    return v;
  });
