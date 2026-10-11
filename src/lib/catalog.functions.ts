import { chapterNumber, sortChapters } from "./chapter-number";
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export type CatalogItem = {
  id: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  kind: string;
  episodeCount: number;
};

export const listCatalog = createServerFn({ method: "GET" }).handler(async (): Promise<CatalogItem[]> => {
  const { data, error } = await publicClient()
    .from("contents")
    .select("id, title, description, cover_url, hd_cover_url, hd_checked_at, kind, updated_at, episodes(count)")
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error) {
    console.error(error);
    return [];
  }
  const { fillHdCovers } = await import("./hd-cover.server");
  const rows = await fillHdCovers(data ?? []);
  return rows.map((c) => ({
    id: c.id,
    title: c.title,
    description: c.description,
    cover_url: c.hd_cover_url || c.cover_url,
    kind: c.kind,
    episodeCount: (c.episodes as unknown as { count: number }[])?.[0]?.count ?? 0,
  }));
});

export const getCatalogItem = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = publicClient();
    const { data: content, error } = await db
      .from("contents")
      .select("id, title, description, cover_url, hd_cover_url, hd_checked_at, kind")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error("Could not load content");
    if (!content) return null;
    const { fillHdCovers } = await import("./hd-cover.server");
    await fillHdCovers([content], 1);
    const { data: episodes } = await db
      .from("episodes")
      .select("id, season, number, title, url, stable_key, sort_order")
      .eq("content_id", data.id)
      .limit(3000);
    const sorted = sortChapters(episodes ?? []).map(({ url: _u, stable_key: _k, ...e }) => e);
    const { hd_cover_url, hd_checked_at: _c, ...base } = content;
    return { ...base, cover_url: hd_cover_url || base.cover_url, episodes: sorted };
  });

export const getEpisode = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = publicClient();
    const { data: ep, error } = await db
      .from("episodes")
      .select("id, content_id, season, number, title, url, stable_key, playback_urls, sort_order")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error("Could not load episode");
    if (!ep) return null;
    const [{ data: content }, { data: siblings }] = await Promise.all([
      db.from("contents").select("id, title, cover_url, hd_cover_url").eq("id", ep.content_id).maybeSingle(),
      db.from("episodes").select("id, season, number, title, url, stable_key, sort_order").eq("content_id", ep.content_id).limit(3000),
    ]);
    const list = sortChapters(siblings ?? []);
    const idx = list.findIndex((s) => s.id === ep.id);
    const playback = Array.isArray(ep.playback_urls) ? (ep.playback_urls as string[]) : [];
    const { url: _u, stable_key: _k, ...rest } = ep;
    return {
      ...rest,
      chapter: idx >= 0 ? list[idx]!.chapter : chapterNumber(ep),
      playback_urls: playback,
      content: content ? { id: content.id, title: content.title, cover_url: content.hd_cover_url || content.cover_url } : null,
      prevId: idx > 0 ? list[idx - 1]!.id : null,
      nextId: idx >= 0 && idx < list.length - 1 ? list[idx + 1]!.id : null,
      episodes: list.map((s) => ({ id: s.id, season: s.season, chapter: s.chapter })),
    };
  });

// Home hero: high-quality covers (AniList -> Jikan -> Kitsu) only for series already in the catalog.
export const getHeroCovers = createServerFn({ method: "GET" }).handler(async () => {
  const { findHeroCover } = await import("./cover-lookup.server");
  const { data } = await publicClient()
    .from("contents")
    .select("id,title,cover_url,kind,description,episodes(count)")
    .order("updated_at", { ascending: false })
    .limit(30);
  const all = data ?? [];
  // Series first; movies only fill remaining slots.
  const rows = [...all.filter((r) => r.kind !== "movie"), ...all.filter((r) => r.kind === "movie")].slice(0, 6);
  const out = await Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      title: r.title,
      kind: r.kind,
      description: r.description,
      episodeCount: (r.episodes as unknown as { count: number }[])?.[0]?.count ?? 0,
      src: (await findHeroCover(r.title, r.cover_url)) ?? r.cover_url,
    })),
  );
  return out.filter((r): r is typeof r & { src: string } => !!r.src);
});

// Chapter thumbnails + description fallback from AniList -> Jikan -> Kitsu.
export const getSeriesExtras = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ title: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const { findSeriesExtras } = await import("./cover-lookup.server");
    return findSeriesExtras(data.title);
  });

export const getSeriesInfo = createServerFn({ method: "GET" })
  .inputValidator((d: { title: string }) => z.object({ title: z.string().min(1).max(300) }).parse(d))
  .handler(async ({ data }) => {
    const { findSeriesInfo } = await import("./series-info.server");
    return findSeriesInfo(data.title);
  });

export const translateTexts = createServerFn({ method: "POST" })
  .inputValidator((d: { lang: string; texts: string[] }) => z.object({ lang: z.string().min(2).max(8), texts: z.array(z.string().max(2000)).max(60) }).parse(d))
  .handler(async ({ data }) => {
    const key = process.env["LOVABLE_API_KEY"];
    if (!key || !data.texts.length) return [] as string[];
    try {
      const r = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
        method: "POST",
        headers: { "Lovable-API-Key": key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Lovable-AIG-SDK": "fetch" },
        body: JSON.stringify({
          model: "openai/gpt-6-astra",
          stream: true,
          store: false,
          reasoning: { effort: "low" },
          instructions: `Translate each UI string of an anime streaming app into the language with code "${data.lang}". Keep anime titles, character names, brand names (AniVell, Instagram, Sam Takumi), numbers and punctuation unchanged. Every string must end up in that language, whatever language it is written in now (Spanish, English, etc.). Return the same count and order.`,
          input: JSON.stringify(data.texts),
          text: { format: { type: "json_schema", name: "tr", strict: true, schema: { type: "object", additionalProperties: false, required: ["t"], properties: { t: { type: "array", items: { type: "string" } } } } } },
        }),
      });
      if (!r.ok || !r.body) return [] as string[];
      let txt = "", buf = "";
      const rd = r.body.getReader(); const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n"); buf = lines.pop() ?? "";
        for (const l of lines) {
          if (!l.startsWith("data:")) continue;
          try { const ev = JSON.parse(l.slice(5)); if (ev.type === "response.output_text.delta") txt += ev.delta; } catch { /* skip */ }
        }
      }
      const out = JSON.parse(txt || "{}").t;
      return Array.isArray(out) && out.length === data.texts.length ? out.map((x: unknown, i: number) => (typeof x === "string" && x ? x : data.texts[i]!)) : ([] as string[]);
    } catch {
      return [] as string[];
    }
  });

// Home genre rows: genres per catalog title via AniList -> Jikan.
export const getCatalogGenres = createServerFn({ method: "POST" })
  .inputValidator((d: { titles: string[] }) => z.object({ titles: z.array(z.string().min(1).max(300)).max(500) }).parse(d))
  .handler(async ({ data }) => {
    const { findGenres } = await import("./genres.server");
    return findGenres([...new Set(data.titles)]);
  });
