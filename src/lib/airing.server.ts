import { z } from "zod";
import { cleanAnimeName } from "./cover-lookup.server";
import { nextScan, sameReleaseTitle, scanDue, type ScanPolicy } from "./airing-policy";

const WEEK_MS = 7 * 24 * 3600_000;
const titleSchema = z.object({ romaji: z.string().nullable(), english: z.string().nullable(), native: z.string().nullable() });
const mediaSchema = z.object({ id: z.number().int(), title: titleSchema, synonyms: z.array(z.string()).default([]), status: z.string(), episodes: z.number().int().nullable().optional(), nextAiringEpisode: z.object({ episode: z.number(), airingAt: z.number() }).nullable(), startDate: z.object({ year: z.number().nullable(), month: z.number().nullable(), day: z.number().nullable() }).optional(), relations: z.object({ edges: z.array(z.object({ relationType: z.string(), node: z.object({ id: z.number(), title: titleSchema, status: z.string(), startDate: z.object({ year: z.number().nullable(), month: z.number().nullable(), day: z.number().nullable() }) }) })) }).optional() });
const FIELDS = "id title{romaji english native} synonyms status episodes nextAiringEpisode{episode airingAt} startDate{year month day} relations{edges{relationType node{id title{romaji english native} status startDate{year month day}}}}";

async function dbClient() { const { supabaseAdmin } = await import("@/integrations/supabase/client.server"); return supabaseAdmin; }
type Db = Awaited<ReturnType<typeof dbClient>>;
type Json = import("@/integrations/supabase/types").Json;
const asJson = (value: object): NonNullable<Json> => JSON.parse(JSON.stringify(value)) as NonNullable<Json>;
type Schedule = import("@/integrations/supabase/types").Database["public"]["Tables"]["airing_schedules"]["Row"];

async function gql(query: string, variables: Record<string, unknown>) {
  const response = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`AniList: HTTP ${response.status}`);
  const body = z.object({ data: z.record(z.unknown()).nullable().optional(), errors: z.array(z.object({ message: z.string() })).optional() }).parse(await response.json());
  if (!body.data || body.errors?.length) throw new Error("AniList no devolvió datos válidos");
  return body.data;
}

async function researchOne(db: Db, content: { id: string; title: string }, schedule: Schedule, now: Date) {
  try {
    const data = await gql(`query($id:Int,$search:String){Media(id:$id,search:$search,type:ANIME){${FIELDS}}}`, schedule.anilist_id ? { id: schedule.anilist_id } : { search: cleanAnimeName(content.title) });
    const media = mediaSchema.parse(data["Media"]);
    const titles = [media.title.romaji, media.title.english, media.title.native, ...media.synonyms].filter((s): s is string => Boolean(s));
    if (!schedule.anilist_id && !titles.some((t) => sameReleaseTitle(cleanAnimeName(content.title), t))) {
      throw new Error("Coincidencia ambigua: horario sin confirmar");
    }
    const airing = media.nextAiringEpisode ? new Date(media.nextAiringEpisode.airingAt * 1000).toISOString() : null;
    const relations = (media.relations?.edges ?? []).filter((r) => ["SEQUEL", "PREQUEL"].includes(r.relationType)).map((r) => ({ id: r.node.id, title: r.node.title.english || r.node.title.romaji || r.node.title.native, status: r.node.status, date: r.node.startDate, relation: r.relationType }));
    const { error } = await db.from("airing_schedules").update({ anilist_id: media.id, metadata_source: "AniList", titles, release_status: media.status, airing_at: airing, next_episode: media.nextAiringEpisode?.episode ?? null, related_releases: asJson(relations), total_episodes: media.episodes ?? null, researched_at: now.toISOString(), research_due_at: new Date(now.getTime() + WEEK_MS).toISOString(), research_error: null, updated_at: now.toISOString() }).eq("content_id", content.id);
    if (error) throw error;
    const { data: contentPolicy, error: policyError } = await db.from("contents").select("auto_sync,auto_sync_days").eq("id", content.id).single();
    if (policyError) throw policyError;
    if (contentPolicy) {
      const updated = { ...schedule, airing_at: airing, release_status: media.status };
      const { error: nextError } = await db.from("airing_schedules").update({ next_scan_at: nextScan(policyFor(contentPolicy, updated), now) }).eq("content_id", content.id);
      if (nextError) throw nextError;
    }
  } catch (error) {
    // Jikan can confirm status/identity but cannot confirm an absolute airing timestamp.
    let fallback = false;
    if (!schedule.anilist_id) {
      try {
        const response = await fetch(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(cleanAnimeName(content.title))}&limit=3`, { signal: AbortSignal.timeout(6000) });
        if (!response.ok) throw new Error("Jikan no disponible");
        const body = z.object({ data: z.array(z.object({ mal_id: z.number(), title: z.string(), title_english: z.string().nullable(), title_japanese: z.string().nullable(), status: z.string(), episodes: z.number().nullable().optional(), titles: z.array(z.object({ title: z.string() })).optional() })) }).parse(await response.json());
        const match = body.data.find((m) => [m.title, m.title_english, m.title_japanese, ...(m.titles ?? []).map((t) => t.title)].some((t) => t && sameReleaseTitle(content.title, t)));
        if (match) {
          await db.from("airing_schedules").update({ metadata_source: "Jikan", release_status: match.status === "Currently Airing" ? "RELEASING" : match.status === "Not yet aired" ? "NOT_YET_RELEASED" : "FINISHED", titles: asJson([match.title, match.title_english, match.title_japanese].filter(Boolean)), total_episodes: match.episodes ?? null, researched_at: now.toISOString() }).eq("content_id", content.id);
          fallback = true;
        }
      } catch { /* keep the last confirmed schedule */ }
    }
    await db.from("airing_schedules").update({ research_error: `${error instanceof Error ? error.message : "Error de investigación"}${fallback ? " · Estado confirmado por Jikan; hora no confirmada" : ""}`, research_due_at: new Date(now.getTime() + 6 * 3600_000).toISOString() }).eq("content_id", content.id);
  }
}

export async function researchReleases() {
  const db = await dbClient();
  const now = new Date();
  await db.from("release_research").upsert({ id: 1 }, { onConflict: "id", ignoreDuplicates: true });
  const { data: state } = await db.from("release_research").select("*").eq("id", 1).single();
  if (!state || state.next_run_at > now.toISOString()) return;
  const { data: claimed } = await db.from("release_research").update({ lease_until: new Date(now.getTime() + 60000).toISOString() }).eq("id", 1).or(`lease_until.is.null,lease_until.lt.${now.toISOString()}`).select("id").maybeSingle();
  if (!claimed) return;
  try {
    const result = await gql(`query{airing:Page(page:1,perPage:50){media(type:ANIME,status:RELEASING,sort:POPULARITY_DESC){${FIELDS}}} upcoming:Page(page:1,perPage:50){media(type:ANIME,status:NOT_YET_RELEASED,sort:START_DATE){${FIELDS}}}}`, {});
    const page = z.object({ media: z.array(mediaSchema) });
    const releases = [...page.parse(result["airing"]).media, ...page.parse(result["upcoming"]).media];
    const unique = [...new Map(releases.map((m) => [m.id, m])).values()];
    await db.from("release_research").update({ releases: asJson(unique), last_success_at: now.toISOString(), next_run_at: new Date(now.getTime() + WEEK_MS).toISOString(), last_error: null, lease_until: null }).eq("id", 1);
  } catch (error) {
    await db.from("release_research").update({ last_error: error instanceof Error ? error.message : "No se pudo investigar estrenos", next_run_at: new Date(now.getTime() + 6 * 3600_000).toISOString(), lease_until: null }).eq("id", 1);
  }
}

export async function ensureSchedules(db: Db) {
  const { data: contents, error } = await db.from("contents").select("id,title,auto_sync,auto_sync_days").eq("kind", "series").order("id");
  if (error) throw error;
  const all = contents ?? [];
  if (all.length) { const { error: insertError } = await db.from("airing_schedules").upsert(all.map((c) => ({ content_id: c.id })), { onConflict: "content_id", ignoreDuplicates: true }); if (insertError) throw insertError; }
  return all;
}

export function policyFor(content: { auto_sync: boolean; auto_sync_days: number[] }, schedule: Schedule): ScanPolicy {
  const automatic = Boolean(schedule.airing_at && ["RELEASING", "NOT_YET_RELEASED"].includes(schedule.release_status));
  return { enabled: automatic || content.auto_sync, automatic, staggerKey: schedule.content_id, days: content.auto_sync_days, airingAt: schedule.airing_at, status: schedule.release_status, lastAttempt: schedule.last_attempt_at, failures: schedule.failure_count };
}

export async function scanContent(id: string, trigger: "manual" | "automatic") {
  const db = await dbClient();
  await db.from("airing_schedules").upsert({ content_id: id }, { onConflict: "content_id", ignoreDuplicates: true });
  const now = new Date();
  const { data: claimed, error: claimError } = await db.rpc("claim_airing_scan", { p_content_id: id, p_now: now.toISOString() });
  if (claimError) throw claimError;
  if (!claimed) return { added: 0, error: "Esta serie ya se está revisando" };
  const { data: log, error: logError } = await db.from("airing_scan_logs").insert({ content_id: id, trigger_kind: trigger, status: "running" }).select("id").single();
  if (logError) { await db.from("airing_schedules").update({ lease_until: null }).eq("content_id", id); throw logError; }
  let result: { added: number; error?: string | undefined };
  try {
    const { refreshContent } = await import("./auto-sync.server");
    result = await refreshContent(id);
  } catch (error) { result = { added: 0, error: error instanceof Error ? error.message : "Error al revisar la fuente" }; }
  const [{ data: old }, { data: content }] = await Promise.all([db.from("airing_schedules").select("*").eq("content_id", id).single(), db.from("contents").select("auto_sync,auto_sync_days").eq("id", id).single()]);
  const finished = new Date();
  if (old && content) {
    const failures = result.error ? old.failure_count + 1 : 0;
    const lastAttempt = now.toISOString();
    await db.from("airing_schedules").update({ last_attempt_at: lastAttempt, last_success_at: result.error ? old.last_success_at : finished.toISOString(), last_added: result.added, failure_count: failures, last_error: result.error ?? null, lease_until: null, next_scan_at: nextScan({ ...policyFor(content, old), lastAttempt, failures }, finished), updated_at: finished.toISOString(), ...(old.airing_at && finished.getTime() > Date.parse(old.airing_at) + 3600_000 ? { research_due_at: finished.toISOString() } : {}) }).eq("content_id", id);
  }
  if (log) await db.from("airing_scan_logs").update({ status: result.error ? "error" : result.added ? "added" : "waiting", added: result.added, message: result.error ?? (result.added ? "Capítulos nuevos guardados" : "Todavía no hay capítulos nuevos disponibles"), finished_at: finished.toISOString() }).eq("id", log.id);
  return result;
}

/** Bounded work per callback; every due row remains persistent until processed. */
export async function runAiringTick() {
  const db = await dbClient();
  const now = new Date();
  await db.from("release_research").upsert({ id: 1 }, { onConflict: "id", ignoreDuplicates: true });
  const { data: claimed, error: lockError } = await db.rpc("claim_airing_tick", { p_now: now.toISOString() });
  if (lockError) throw lockError;
  if (!claimed) return [];
  try {
    const contents = await ensureSchedules(db);
    const { data: schedules, error } = await db.from("airing_schedules").select("*").order("research_due_at");
    if (error) throw error;
    const byId = new Map(contents.map((c) => [c.id, c]));
    const due: { id: string; at: string }[] = [];
    for (const schedule of schedules ?? []) {
      const content = byId.get(schedule.content_id);
      if (!content) continue;
      const policy = policyFor(content, schedule);
      const at = nextScan(policy, now);
      if (at !== schedule.next_scan_at) {
        const { error: saveError } = await db.from("airing_schedules").update({ next_scan_at: at }).eq("content_id", content.id);
        if (saveError) throw saveError;
      }
      if (scanDue(policy, now)) due.push({ id: content.id, at: schedule.next_scan_at ?? at ?? now.toISOString() });
    }
    due.sort((a, b) => a.at.localeCompare(b.at));
    const results = [];
    // One series at a time; at most two per run. Scan before metadata research.
    for (const item of due.slice(0, 2)) results.push(await scanContent(item.id, "automatic"));
    const research = (schedules ?? []).filter((s) => s.research_due_at <= now.toISOString() && (!s.lease_until || s.lease_until <= now.toISOString())).slice(0, due.length ? 0 : 1);
    for (const schedule of research) {
      const content = byId.get(schedule.content_id);
      if (content) await researchOne(db, content, schedule, now);
    }
    return results;
  } finally {
    const { error: releaseError } = await db.from("release_research").update({ scan_lease_until: null }).eq("id", 1);
    if (releaseError) throw releaseError;
  }
}

export async function requestResearch(id?: string) {
  const db = await dbClient();
  const contents = await ensureSchedules(db);
  const content = contents.find((c) => c.id === id);
  if (content) {
    const { data: schedule } = await db.from("airing_schedules").select("*").eq("content_id", content.id).single();
    if (schedule) await researchOne(db, content, schedule, new Date());
  } else {
    await db.from("airing_schedules").update({ research_due_at: new Date().toISOString() }).not("content_id", "is", null);
    await db.from("release_research").upsert({ id: 1, next_run_at: new Date().toISOString() });
    await researchReleases();
  }
}