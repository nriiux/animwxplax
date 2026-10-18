import { chapterNumber } from "./chapter-number";
import { episodeIdentity } from "./airing-policy";
import { discover } from "./discovery.server";
import type { DiscoveryResult } from "./discovery-types";
import { broadcast, type PushEvent } from "./webpush.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const LOCK_MINUTES = 15;

/** Merge discovered data without ever deleting existing rows. */
export async function saveDiscovery(sourceId: string, result: DiscoveryResult, opts: { notify?: boolean } = {}) {
  const db = await admin();
  const now = new Date().toISOString();
  const stats = { contentsAdded: 0, contentsUpdated: 0, episodesAdded: 0, episodesUpdated: 0 };
  const events: PushEvent[] = [];

  for (const c of result.contents) {
    const { data: existing, error: selErr } = await db
      .from("contents")
      .select("id, title, description, cover_url, url, kind")
      .eq("source_id", sourceId)
      .eq("stable_key", c.key)
      .maybeSingle();
    if (selErr) throw selErr;

    let contentId: string;
    if (existing) {
      contentId = existing.id;
      const changed =
        (c.title && c.title !== existing.title) ||
        (c.cover && c.cover !== existing.cover_url) ||
        (c.description && c.description !== existing.description);
      if (changed) events.push({ kind: "seriesUpdate", title: c.title || existing.title, cover: c.cover ?? existing.cover_url, contentId: existing.id });
      const { error } = await db
        .from("contents")
        .update({
          title: c.title || existing.title,
          description: c.description ?? existing.description,
          cover_url: c.cover ?? existing.cover_url,
          url: c.url ?? existing.url,
          kind: c.kind,
          last_seen_at: now,
          updated_at: now,
        })
        .eq("id", contentId);
      if (error) throw error;
      stats.contentsUpdated++;
    } else {
      const { data, error } = await db
        .from("contents")
        .insert({
          source_id: sourceId,
          stable_key: c.key,
          title: c.title,
          description: c.description,
          cover_url: c.cover,
          url: c.url,
          kind: c.kind,
        })
        .select("id")
        .single();
      if (error) throw error;
      contentId = data.id;
      stats.contentsAdded++;
      events.push({ kind: "newAnime", title: c.title, cover: c.cover, contentId });
    }

    if (!c.episodes.length) continue;
    const { data: oldEps, error: epErr } = await db
      .from("episodes")
      .select("stable_key, season, number, title, url, playback_urls, sort_order")
      .eq("content_id", contentId);
    if (epErr) throw epErr;
    const byKey = new Map((oldEps ?? []).map((e) => [e.stable_key, e]));
    const byNumber = new Map((oldEps ?? []).map((e) => [episodeIdentity(e.season, e.number), e]));
    const uniqueEpisodes = new Map<string, typeof c.episodes[number]>();
    c.episodes.forEach((e, i) => {
      const num = chapterNumber({ number: e.number, title: e.title, url: e.url, stable_key: e.key }, i);
      const identity = episodeIdentity(e.season, num) ?? e.key;
      const old = byKey.get(e.key) ?? byNumber.get(identity);
      const key = old?.stable_key ?? e.key;
      const prior = uniqueEpisodes.get(key);
      uniqueEpisodes.set(key, { ...e, key, number: num, playback: [...new Set([...(prior?.playback ?? []), ...e.playback])].slice(0, 30) });
    });
    const discoveredEpisodes = [...uniqueEpisodes.values()];

    const isNewContent = !existing;
    const hadEpisodes = (oldEps ?? []).length > 0;
    const added = discoveredEpisodes.filter((e) => !byKey.has(e.key)).length;
    if (!isNewContent && hadEpisodes && added > 0) {
      const i = events.findIndex((x) => x.contentId === contentId);
      if (i >= 0) events.splice(i, 1);
      events.unshift({ kind: "newChapter", title: c.title || existing?.title || "", cover: c.cover ?? existing?.cover_url ?? null, contentId, chapters: added });
    }
    const rows = discoveredEpisodes.map((e, i) => {
      const old = byKey.get(e.key);
      if (old) stats.episodesUpdated++;
      else stats.episodesAdded++;
      const oldPlayback = old && Array.isArray(old.playback_urls) ? (old.playback_urls as string[]) : [];
      const season = e.season ?? old?.season ?? null;
      const num = chapterNumber({ number: e.number ?? old?.number ?? null, title: e.title, url: e.url, stable_key: e.key }, i);
      return {
        content_id: contentId,
        stable_key: e.key,
        season,
        number: num,
        title: e.title ?? old?.title ?? null,
        url: e.url ?? old?.url ?? null,
        playback_urls: e.playback.length ? e.playback : oldPlayback,
        sort_order: (season ?? 1) * 1_000_000 + Math.round(num * 100),
        last_seen_at: now,
        updated_at: now,
      };
    });
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from("episodes").upsert(rows.slice(i, i + 500), { onConflict: "content_id,stable_key" });
      if (error) throw error;
    }
  }
  // Real events only; skip first-ever import of a source to avoid a flood.
  const firstImport = stats.contentsUpdated === 0 && stats.contentsAdded > 3;
  if (opts.notify !== false) await broadcast(firstImport ? events.filter((e) => e.kind !== "newAnime").concat(events.filter((e) => e.kind === "newAnime").slice(0, 1)) : events);
  return stats;
}

async function log(sourceId: string, status: string, message: string | null, stats: object = {}) {
  const db = await admin();
  await db.from("sync_logs").insert({ source_id: sourceId, status, message, stats: stats as never });
}

/** Run a full discovery + merge for one source. Returns false when already running. */
export async function runSync(sourceId: string): Promise<{ started: boolean; error?: string }> {
  const db = await admin();
  const staleBefore = new Date(Date.now() - LOCK_MINUTES * 60_000).toISOString();
  const { data: locked, error: lockErr } = await db
    .from("sources")
    .update({ status: "syncing", sync_started_at: new Date().toISOString(), progress: { stage: "Starting" } })
    .eq("id", sourceId)
    .or(`status.neq.syncing,sync_started_at.lt.${staleBefore}`)
    .select("id, url")
    .maybeSingle();
  if (lockErr) throw lockErr;
  if (!locked) return { started: false };

  try {
    const result = await discover(locked.url, async (p) => {
      await db.from("sources").update({ progress: p }).eq("id", sourceId);
    });
    if (result.contents.length === 0) {
      throw new Error(result.warnings[0] ?? "Nothing was detected; existing data was kept.");
    }
    const stats = await saveDiscovery(sourceId, result);
    await db
      .from("sources")
      .update({
        status: "ok",
        last_synced_at: new Date().toISOString(),
        last_error: result.warnings.length ? result.warnings.slice(0, 5).join(" · ") : null,
        progress: { stage: "Done" },
        updated_at: new Date().toISOString(),
      })
      .eq("id", sourceId);
    await log(sourceId, "ok", result.warnings.slice(0, 10).join("\n") || null, { ...stats, pages: result.pagesFetched });
    return { started: true };
  } catch (e) {
    const message = (e as Error).message || "Unknown error";
    await db
      .from("sources")
      .update({ status: "error", last_error: message, progress: {}, updated_at: new Date().toISOString() })
      .eq("id", sourceId);
    await log(sourceId, "error", message);
    return { started: true, error: message };
  }
}
