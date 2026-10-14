import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const token = z.string().min(10).max(2000);

async function guard(t: string) {
  const { requireAdmin } = await import("./admin-auth.server");
  requireAdmin(t);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const norm = (t: string) => t.toLowerCase()
  .replace(/[:\-–(].*$/, "")
  .replace(/\b(\d+(st|nd|rd|th)\s+season|season\s*\d+|temporada\s*\d+|part\s*\d+|parte\s*\d+|ii+|iv|v|\d+)\b/g, "")
  .replace(/[^a-z0-9]+/g, " ").trim();
const seasonOf = (t: string) => Number(t.match(/(\d+)(?:st|nd|rd|th)?\s*season|season\s*(\d+)|temporada\s*(\d+)/i)?.slice(1).find(Boolean) ?? (/\bii\b/i.test(t) ? 2 : /\biii\b/i.test(t) ? 3 : 1));
const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120) || "x";

export const anikotoSearch = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, q: z.string().trim().min(1).max(120) }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    try {
      const { searchAnikoto, getSeries } = await import("./anikoto.server");
      const found = await searchAnikoto(data.q);
      const detailed = await Promise.all(found.map(async (f) => {
        const s = await getSeries(f.id).catch(() => null);
        const eps = (s?.episodes ?? []).filter((e) => e.embed_url?.sub || e.embed_url?.dub);
        return { ...f, available: eps.length, special: /movie|ova|special|film/i.test(f.title) };
      }));
      const map = new Map<string, typeof detailed>();
      for (const d of detailed) { const k = norm(d.title) || String(d.id); map.set(k, [...(map.get(k) ?? []), d]); }
      const keys = [...map.keys()].map((k) => `anikoto:${slugify(k)}`);
      const { data: have } = keys.length ? await db.from("contents").select("stable_key").in("stable_key", keys) : { data: [] };
      const added = new Set((have ?? []).map((h) => h.stable_key));
      const groups = [...map.entries()].map(([k, items]) => {
        const sorted = [...items].sort((a, b) => Number(a.special) - Number(b.special) || seasonOf(a.title) - seasonOf(b.title) || (a.year ?? 0) - (b.year ?? 0));
        let n = 0;
        const key = slugify(k);
        return {
          key, title: sorted[0]!.title, cover: sorted[0]!.poster, added: added.has(`anikoto:${key}`),
          seasons: sorted.map((s) => ({ id: s.id, title: s.title, cover: s.poster, episodes: s.available, season: s.special ? null : Math.max(++n, seasonOf(s.title)) })),
        };
      });
      return { ok: true as const, groups };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message || "Anikoto no responde" };
    }
  });

export const anikotoImport = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, groupKey: z.string().regex(/^[a-z0-9-]+$/).max(120), groupTitle: z.string().min(1).max(300), id: z.number().int().positive(), season: z.number().int().min(1).max(99) }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { getSeries } = await import("./anikoto.server");
    const s = await getSeries(data.id);
    const eps = [...(s.episodes ?? [])].sort((a, b) => a.number - b.number);
    if (!eps.length) throw new Error("La temporada no tiene capítulos disponibles");
    const url = "https://anikotoapi.site";
    let { data: src } = await db.from("sources").select("id").eq("url", url).maybeSingle();
    if (!src) {
      const ins = await db.from("sources").insert({ name: "Anikoto (API)", url, enabled: false }).select("id").single();
      if (ins.error) throw new Error(ins.error.message);
      src = ins.data;
    }
    const key = `anikoto:${data.groupKey}`;
    const playable = eps.map((e) => ({ e, urls: [e.embed_url?.sub, e.embed_url?.dub ? `${e.embed_url.dub}#av-lang=dub` : undefined].filter((u): u is string => !!u && /^https:\/\//.test(u)) }));
    const { saveDiscovery } = await import("./sync.server");
    await saveDiscovery(src.id, {
      contents: [{
        key, title: data.groupTitle, description: s.anime.description ?? null, cover: s.anime.poster ?? null, url: null, kind: "series",
        episodes: playable.filter((x) => x.urls.length).slice(0, 3000).map((x) => ({ key: `anikoto:${data.id}:${x.e.number}`, season: data.season, number: x.e.number, title: `Capítulo ${x.e.number}`, url: null, playback: x.urls })),
      }],
      warnings: [], pagesFetched: 1,
    }, { notify: true });
    return { total: eps.length, failed: playable.filter((x) => !x.urls.length).map((x) => x.e.number) };
  });
