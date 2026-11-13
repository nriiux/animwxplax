import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { discoveryResultSchema } from "./discovery-types";

const tokenSchema = z.object({ token: z.string().min(10).max(2000) });
const urlSchema = z
  .string()
  .trim()
  .url()
  .max(2000)
  .refine((u) => /^https?:\/\//i.test(u), "Only http(s) URLs are allowed");

async function guard(token: string) {
  const { requireAdmin } = await import("./admin-auth.server");
  requireAdmin(token);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const adminLogin = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().max(200), password: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const { checkPassword, issueToken } = await import("./admin-auth.server");
    await new Promise((r) => setTimeout(r, 400));
    if (!(await checkPassword(data.email, data.password))) return { ok: false as const, error: "Incorrect email or password" };
    return { ok: true as const, token: issueToken() };
  });

export const listSources = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { data: sources, error } = await db.from("sources").select("*").order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const { data: counts } = await db.from("contents").select("source_id");
    const countMap: Record<string, number> = {};
    (counts ?? []).forEach((c) => (countMap[c.source_id] = (countMap[c.source_id] ?? 0) + 1));
    return (sources ?? []).map((s) => ({ ...s, contentCount: countMap[s.id] ?? 0 }));
  });

export const saveSource = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    tokenSchema
      .extend({
        id: z.string().uuid().optional(),
        name: z.string().trim().min(1).max(120),
        url: urlSchema,
        enabled: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    if (data.id) {
      const patch: { name: string; url: string; enabled?: boolean; updated_at: string } = {
        name: data.name,
        url: data.url,
        updated_at: new Date().toISOString(),
      };
      if (data.enabled !== undefined) patch.enabled = data.enabled;
      const { error } = await db.from("sources").update(patch).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await db
      .from("sources")
      .insert({ name: data.name, url: data.url, enabled: data.enabled ?? true })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const toggleSource = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ id: z.string().uuid(), enabled: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { error } = await db.from("sources").update({ enabled: data.enabled }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteSource = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { error } = await db.from("sources").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const analyzeUrl = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ url: urlSchema }).parse(d))
  .handler(async ({ data }) => {
    await guard(data.token);
    const { discover } = await import("./discovery.server");
    try {
      const result = await discover(data.url);
      const { findAnimeCover } = await import("./cover-lookup.server");
      await Promise.all(
        result.contents.slice(0, 20).map(async (c) => {
          const ext = await findAnimeCover(c.title).catch(() => null);
          if (ext) c.cover = ext;
        }),
      );
      return { ok: true as const, result };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message || "Analysis failed" };
    }
  });

export const savePreview = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ sourceId: z.string().uuid(), result: discoveryResultSchema }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { saveDiscovery } = await import("./sync.server");
    const stats = await saveDiscovery(data.sourceId, data.result);
    await db
      .from("sources")
      .update({ last_synced_at: new Date().toISOString(), status: "ok", last_error: null })
      .eq("id", data.sourceId);
    await db.from("sync_logs").insert({ source_id: data.sourceId, status: "ok", message: "Saved from preview", stats });
    return stats;
  });

export const syncSource = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await guard(data.token);
    const { runSync } = await import("./sync.server");
    return runSync(data.id);
  });

export const getSourceDetail = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const [{ data: contents }, { data: logs }] = await Promise.all([
      db
        .from("contents")
        .select("id, title, cover_url, url, kind, updated_at, episodes(id, season, number, title, url, playback_urls, sort_order)")
        .eq("source_id", data.id)
        .order("title"),
      db.from("sync_logs").select("*").eq("source_id", data.id).order("created_at", { ascending: false }).limit(10),
    ]);
    return {
      contents: (contents ?? []).map((c) => ({
        ...c,
        episodes: [...(c.episodes ?? [])].sort((a, b) => a.sort_order - b.sort_order),
      })),
      logs: logs ?? [],
    };
  });

export const addRepository = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ url: urlSchema }).parse(d))
  .handler(async ({ data }) => {
    await guard(data.token);
    const { registerRepository } = await import("./repo.server");
    try {
      return { ok: true as const, ...(await registerRepository(data.url)) };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message || "Could not read repository" };
    }
  });

export const listRepositories = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { data: repos } = await db.from("extension_repos").select("*").order("created_at", { ascending: false });
    return repos ?? [];
  });

export const deleteRepository = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    await db.from("extension_repos").delete().eq("id", data.id);
    return { ok: true };
  });

export const deleteAllSources = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { error } = await db.from("sources").delete().not("id", "is", null);
    if (error) throw new Error(error.message);
    await db.from("extension_repos").delete().not("id", "is", null);
    return { ok: true };
  });

export const listMovies = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { data: rows, error } = await db
      .from("contents")
      .select("id, title, cover_url, episodes(season)")
      .order("title");
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r) => {
      const eps = (r.episodes ?? []) as { season: number | null }[];
      return { id: r.id, title: r.title, cover_url: r.cover_url, episodes: eps.length, seasons: new Set(eps.map((e) => e.season ?? 1)).size };
    });
  });

export const addEpisodeUrl = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    tokenSchema.extend({ contentId: z.string().uuid(), url: urlSchema, season: z.number().int().min(1).max(99).nullable(), count: z.number().int().min(1).max(500).nullable().optional() }).parse(d),
  )
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { data: content, error } = await db
      .from("contents").select("id, source_id, stable_key, title").eq("id", data.contentId).single();
    if (error || !content) return { ok: false as const, error: "Series not found" };
    const { manualEpisodes, patternEpisodes, seasonFromUrl } = await import("./manual-add.server");
    try {
      let eps;
      let failed: number[] = [];
      let skipped = 0;
      if (data.count) {
        const season = data.season ?? seasonFromUrl(data.url) ?? 1;
        const { data: have } = await db.from("episodes").select("number, playback_urls").eq("content_id", content.id).eq("season", season);
        const skip = new Set((have ?? []).filter((e) => Array.isArray(e.playback_urls) && e.playback_urls.length).map((e) => Number(e.number)));
        skipped = [...skip].filter((n) => n <= data.count!).length;
        const r = await patternEpisodes(data.url, season, data.count, skip);
        eps = r.episodes; failed = r.failed;
        if (!eps.length) return { ok: true as const, added: 0, updated: 0, seasons: [season], failed, skipped };
      } else eps = await manualEpisodes(data.url, data.season);
      if (!eps.length) return { ok: false as const, error: "No chapters detected at that URL" };
      const { saveDiscovery } = await import("./sync.server");
      const stats = await saveDiscovery(content.source_id, {
        contents: [{ key: content.stable_key, title: content.title, description: null, cover: null, url: null, kind: "series", episodes: eps }],
        warnings: [],
        pagesFetched: 1,
      });
      const seasons = [...new Set(eps.map((e) => e.season ?? 1))].sort((a, b) => a - b);
      return { ok: true as const, added: stats.episodesAdded, updated: stats.episodesUpdated + skipped, seasons, failed };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message || "Scan failed" };
    }
  });

export const addSeriesFromEpisode = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ url: urlSchema }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { followEpisodes, parseEpisodeUrl } = await import("./manual-add.server");
    const p = parseEpisodeUrl(data.url);
    if (!p) return { ok: false as const, error: "El enlace debe incluir el número del episodio (por ejemplo …-episodio-1/ o ?ep=1)" };
    try {
      const host = new URL(data.url).hostname.replace(/^www\./, "");
      const key = `manual:${host}:${p.base}`;
      const srcUrl = p.build(1, 1);
      let { data: src } = await db.from("sources").select("id").eq("url", srcUrl).maybeSingle();
      if (!src) {
        const ins = await db.from("sources").insert({ name: `${host} · ${p.base}`, url: srcUrl, enabled: false }).select("id").single();
        if (ins.error) throw new Error(ins.error.message);
        src = ins.data;
      }
      const { data: existing } = await db.from("contents").select("id, title, episodes(season, number, playback_urls)").eq("source_id", src.id).eq("stable_key", key).maybeSingle();
      const skip = new Set(
        ((existing?.episodes ?? []) as { season: number | null; number: number | null; playback_urls: unknown }[])
          .filter((e) => Array.isArray(e.playback_urls) && e.playback_urls.length)
          .map((e) => `s${e.season ?? 1}e${e.number}`),
      );
      let title = existing?.title ?? p.base.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      let cover: string | null = null;
      let description: string | null = null;
      try {
        const { discover } = await import("./discovery.server");
        const meta = (await discover(data.url, undefined, { expand: false })).contents[0];
        if (meta) {
          cover = meta.cover;
          description = meta.description;
          if (!existing) {
            const t = meta.title.replace(/\s*[-–|:]?\s*(episodio|episode|cap[ií]tulo|cap|ep)\.?\s*\d+.*$/i, "").trim();
            if (t.length > 1) title = t;
          }
        }
      } catch { /* metadata optional */ }
      try {
        const { findAnimeCover } = await import("./cover-lookup.server");
        const ext = (await findAnimeCover(title)) ?? (await findAnimeCover(p.base));
        if (ext) cover = ext;
      } catch { /* keep scanned cover as fallback */ }
      const r = await followEpisodes(data.url, skip);
      if (!r.episodes.length && !existing) return { ok: false as const, error: "No playable chapters found at that URL" };
      const { saveDiscovery } = await import("./sync.server");
      const stats = await saveDiscovery(src.id, {
        contents: [{ key, title, description, cover, url: null, kind: "series", episodes: r.episodes }],
        warnings: [],
        pagesFetched: r.episodes.length,
      });
      const seasons = [...new Set(r.episodes.map((e) => e.season ?? 1))].sort((a, b) => a - b);
      return { ok: true as const, title, added: stats.episodesAdded, existing: skip.size, seasons, more: r.truncated };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message || "Scan failed" };
    }
  });

export const deleteContent = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const e1 = await db.from("episodes").delete().eq("content_id", data.id);
    if (e1.error) throw new Error(e1.error.message);
    const e2 = await db.from("contents").delete().eq("id", data.id);
    if (e2.error) throw new Error(e2.error.message);
    return { ok: true as const };
  });

export const getAdminEmail = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.parse(d))
  .handler(async ({ data }) => {
    await guard(data.token);
    const { currentEmail } = await import("./admin-auth.server");
    return { email: await currentEmail() };
  });

export const updateCredentials = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    tokenSchema
      .extend({
        currentPassword: z.string().min(1).max(200),
        email: z.string().trim().toLowerCase().email().max(200).optional(),
        password: z.string().min(8).max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { checkPassword, currentEmail, hashPassword } = await import("./admin-auth.server");
    const email = await currentEmail();
    if (!(await checkPassword(email, data.currentPassword))) return { ok: false as const, error: "La contraseña actual no es correcta" };
    const { data: row } = await db.from("admin_credentials").select("password_hash").eq("id", 1).maybeSingle();
    const password_hash = data.password ? hashPassword(data.password) : row?.password_hash ?? hashPassword(data.currentPassword);
    const { error } = await db.from("admin_credentials").upsert({ id: 1, email: data.email ?? email, password_hash, updated_at: new Date().toISOString() });
    if (error) return { ok: false as const, error: "No se pudo guardar" };
    return { ok: true as const };
  });

export const listSyncSeries = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { data: rows, error } = await db
      .from("contents")
      .select("id, title, cover_url, hd_cover_url, auto_sync, auto_sync_days, auto_synced_at, episodes(count)")
      .order("title");
    if (error) throw new Error(error.message);
    const { data: schedules } = await db.from("airing_schedules").select("*");
    const scheduleMap = new Map((schedules ?? []).map((s) => [s.content_id, s]));
    return (rows ?? []).map((r) => ({
      id: r.id, title: r.title, cover: r.hd_cover_url || r.cover_url, auto: r.auto_sync, days: (r.auto_sync_days ?? []) as number[], last: r.auto_synced_at,
      episodes: (r.episodes as unknown as { count: number }[])?.[0]?.count ?? 0,
      schedule: scheduleMap.get(r.id) ?? null,
    }));
  });

export const setAutoSync = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ ids: z.array(z.string().uuid()).max(2000), auto: z.boolean(), days: z.array(z.number().int().min(0).max(6)).max(7).optional() }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    if (!data.ids.length) return { ok: true as const };
    const { error } = await db.from("contents").update(data.days ? { auto_sync: data.auto, auto_sync_days: data.days } : { auto_sync: data.auto }).in("id", data.ids);
    if (error) throw new Error(error.message);
    await db.from("airing_schedules").upsert(data.ids.map((id) => ({ content_id: id, next_scan_at: data.auto ? new Date().toISOString() : null })), { onConflict: "content_id" });
    return { ok: true as const };
  });

export const syncSeriesNow = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await guard(data.token);
    const { scanContent } = await import("./airing.server");
    return scanContent(data.id, "manual");
  });

export const researchAiring = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ id: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data }) => {
    await guard(data.token);
    const { requestResearch } = await import("./airing.server");
    await requestResearch(data.id);
    return { ok: true };
  });

export const getAiringOverview = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const [{ data: research }, { data: logs }] = await Promise.all([
      db.from("release_research").select("last_success_at,next_run_at,last_error,releases").eq("id", 1).maybeSingle(),
      db.from("airing_scan_logs").select("*,contents(title)").order("started_at", { ascending: false }).limit(20),
    ]);
    return { research, logs: logs ?? [] };
  });

export const listContentEpisodes = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { data: rows, error } = await db.from("episodes").select("id, season, number, title, url, sort_order").eq("content_id", data.id);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const deleteEpisode = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { error } = await db.from("episodes").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const listAnalistSeries = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const [{ data: rows, error }, { data: schedules, error: scheduleError }] = await Promise.all([
      db.from("contents").select("id,title,cover_url,hd_cover_url,auto_sync,auto_sync_days,episodes(season,number)").eq("kind", "series").order("title"),
      db.from("airing_schedules").select("*"),
    ]);
    if (error || scheduleError) throw new Error(error?.message ?? scheduleError?.message);
    const { episodeProgress, nextScan } = await import("./airing-policy");
    const { policyFor } = await import("./airing.server");
    const map = new Map((schedules ?? []).map((s) => [s.content_id, s]));
    return (rows ?? []).map((r) => {
      const schedule = map.get(r.id) ?? null;
      const policy = schedule ? policyFor(r, schedule) : null;
      return { id: r.id, title: r.title, cover: r.hd_cover_url || r.cover_url,
        ...episodeProgress(r.episodes ?? [], schedule?.total_episodes ?? null),
        found: schedule?.last_added ?? 0, schedule,
        next: policy ? nextScan(policy, new Date()) : null,
        automatic: policy?.automatic ?? false,
      };
    });
  });

const VERANIME = "https://veranimeonline.co";
/** Searches veranimeonline.co by title; falls back to a slug guess when the site blocks the request. */
export const searchVerAnime = createServerFn({ method: "POST" })
  .inputValidator((d) => tokenSchema.extend({ q: z.string().trim().min(1).max(120) }).parse(d))
  .handler(async ({ data }) => {
    await guard(data.token);
    const slugify = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const out = new Map<string, { slug: string; title: string; cover: string | null }>();
    try {
      const { fetchPage } = await import("./discovery.server");
      const { parse } = await import("node-html-parser");
      const page = await fetchPage(`${VERANIME}/?s=${encodeURIComponent(data.q)}`);
      const root = parse(page.body);
      for (const a of root.querySelectorAll("a[href*='/anime/']")) {
        const m = /\/anime\/([a-z0-9-]+)\/?/i.exec(a.getAttribute("href") ?? "");
        if (!m || out.has(m[1]!)) continue;
        const img = a.querySelector("img");
        const title = (img?.getAttribute("alt") || a.getAttribute("title") || a.textContent || m[1]!).replace(/\s+/g, " ").trim();
        out.set(m[1]!, { slug: m[1]!, title, cover: img?.getAttribute("data-src") ?? img?.getAttribute("src") ?? null });
        if (out.size >= 12) break;
      }
    } catch { /* site protected: use slug guess */ }
    const guess = slugify(data.q);
    if (guess && !out.has(guess)) out.set(guess, { slug: guess, title: data.q, cover: null });
    return [...out.values()].map((r) => ({ ...r, url: `${VERANIME}/episodio/${r.slug}-episodio-1/` }));
  });
