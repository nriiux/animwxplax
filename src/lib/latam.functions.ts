import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { normTitle } from "@/lib/tioanime.functions";

export type LatamSource = { id: string; label: string; type: "mp4" | "hls"; src: string; lang: "sub" | "dub" };
export type LatamResult = { ok: true; sources: LatamSource[] } | { ok: false; message: string };

const BASE = "https://latamanimeapi.lovable.app";
const idCache = new Map<string, number | null>();
const epCache = new Map<string, { at: number; v: LatamResult }>();

async function json(url: string, ms = 12_000): Promise<any> {
  try { const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(ms) }); return await r.json().catch(() => null); } catch { return null; }
}

async function aniTitles(id: number): Promise<string[]> {
  const b = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: "query($id:Int){Media(id:$id){title{romaji english} synonyms}}", variables: { id } }), signal: AbortSignal.timeout(8000) }).then((r) => r.json()).catch(() => null);
  const m = b?.data?.Media;
  return m ? [m.title?.romaji, m.title?.english, ...(m.synonyms ?? [])].filter(Boolean) : [];
}

async function findId(titles: string[]): Promise<number | null> {
  const wanted = new Set(titles.map(normTitle).filter(Boolean));
  for (const t of titles) {
    const k = normTitle(t); if (!k) continue;
    if (idCache.has(k)) { const c = idCache.get(k); if (c) return c; continue; }
    const res = await json(`${BASE}/api/search?q=${encodeURIComponent(t)}`);
    const list: any[] = res?.data?.results ?? [];
    const hit = list.find((d) => wanted.has(normTitle(String(d.title ?? ""))) || wanted.has(normTitle(String(d.altTitle ?? ""))));
    idCache.set(k, hit?.id ?? null);
    if (hit?.id) return hit.id;
  }
  return null;
}

/** LatamAnime: second backup after TioAnime. Streams come through the API's own CORS proxy. */
export const getLatamAnime = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ title: z.string().max(300), anilistId: z.number().int().positive(), episode: z.number().positive() }).parse(d))
  .handler(async ({ data }): Promise<LatamResult> => {
    const key = `${data.anilistId}:${data.episode}`;
    const c = epCache.get(key);
    if (c && Date.now() - c.at < 8 * 60_000) return c.v;
    const id = await findId([...new Set([data.title, ...(await aniTitles(data.anilistId))].filter(Boolean))]);
    if (!id) return { ok: false, message: "LatamAnime no tiene este anime." };
    const ep = await json(`${BASE}/api/anime/${id}/${data.episode}`, 20_000);
    const streams: any[] = ep?.success ? ep.data?.streams ?? [] : [];
    const out: LatamSource[] = [];
    for (const lang of ["sub", "latino"] as const) {
      const list = streams.filter((s) => s.tag === lang && s.proxyUrl);
      const s = list.find((x) => x.type === "mp4") ?? list[0];
      if (s) out.push({ id: `latam:${lang === "sub" ? "sub" : "dub"}`, label: `LatamAnime · ${lang === "sub" ? "Sub" : "Latino"}`, type: s.type === "hls" ? "hls" : "mp4", src: BASE + s.proxyUrl, lang: lang === "sub" ? "sub" : "dub" });
    }
    const v: LatamResult = out.length ? { ok: true, sources: out } : { ok: false, message: "LatamAnime no tiene este episodio." };
    epCache.set(key, { at: Date.now(), v });
    return v;
  });
