import type { DiscoveredEpisode } from "./discovery-types";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

type Content = { id: string; source_id: string; stable_key: string; title: string; kind: string };
type Ep = { stable_key: string; season: number | null; number: number | null; url: string | null; playback_urls: unknown };

const hasVideo = (e: Ep) => Array.isArray(e.playback_urls) && e.playback_urls.length > 0;

/** Checks one series for new chapters (API query or URL rescan) and merges them. Never deletes. */
export async function refreshContent(contentId: string): Promise<{ added: number; error?: string | undefined }> {
  const db = await admin();
  const { data: c } = await db.from("contents").select("id, source_id, stable_key, title, kind").eq("id", contentId).single();
  if (!c) return { added: 0, error: "Serie no encontrada" };
  const { data: epsRaw } = await db.from("episodes").select("stable_key, season, number, url, playback_urls").eq("content_id", c.id).limit(3000);
  const eps = (epsRaw ?? []) as Ep[];
  const have = new Set(eps.filter(hasVideo).map((e) => e.stable_key));
  let found: DiscoveredEpisode[] = [];
  try {
    if (c.stable_key.startsWith("animeav:")) found = await fromAnimeAv(eps, have);
    else if (c.stable_key.startsWith("jimov:")) found = await fromJimov(db, c as Content, eps, have);
    else {
      const withUrl = eps.filter((e) => e.url).sort((a, b) => (b.season ?? 1) - (a.season ?? 1) || Number(b.number) - Number(a.number))[0];
      if (!withUrl?.url) {
        const { runSync } = await import("./sync.server");
        const r = await runSync(c.source_id);
        await mark(c.id);
        return { added: 0, error: r.error };
      }
      const { followEpisodes } = await import("./manual-add.server");
      const skip = new Set(eps.filter(hasVideo).map((e) => `s${e.season ?? 1}e${e.number}`));
      found = (await followEpisodes(withUrl.url, skip, 30)).episodes.filter((e) => !skip.has(`s${e.season ?? 1}e${e.number}`));
    }
  } catch (e) {
    await mark(c.id);
    return { added: 0, error: (e as Error).message };
  }
  let added = 0;
  if (found.length) {
    const { saveDiscovery } = await import("./sync.server");
    const s = await saveDiscovery(c.source_id, {
      contents: [{ key: c.stable_key, title: c.title, description: null, cover: null, url: null, kind: c.kind === "movie" ? "movie" : "series", episodes: found }],
      warnings: [], pagesFetched: found.length,
    });
    added = s.episodesAdded;
  }
  await mark(c.id);
  return { added };
}

async function mark(id: string) {
  const db = await admin();
  await db.from("contents").update({ auto_synced_at: new Date().toISOString() }).eq("id", id);
}

async function fromAnimeAv(eps: Ep[], have: Set<string>) {
  const { getDetail, getEpisode, playbackFrom } = await import("./animeav.server");
  const seasons = new Map<string, number>();
  for (const e of eps) {
    const m = /^animeav:(.+):[\d.]+$/.exec(e.stable_key);
    if (m) seasons.set(m[1]!, e.season ?? 1);
  }
  const out: DiscoveredEpisode[] = [];
  for (const [slug, season] of seasons) {
    const det = await getDetail(slug);
    const missing = (det.episodes ?? []).filter((x) => !have.has(`animeav:${slug}:${x.number}`)).slice(0, 30);
    for (const x of missing) {
      const embeds = await getEpisode(slug, x.number).then((r) => r.embeds ?? []).catch(() => []);
      const playback = playbackFrom(embeds);
      if (playback.length) out.push({ key: `animeav:${slug}:${x.number}`, season, number: x.number, title: `Capítulo ${x.number}`, url: null, playback });
    }
  }
  return out;
}

async function fromJimov(db: Awaited<ReturnType<typeof admin>>, c: Content, eps: Ep[], have: Set<string>) {
  const [, path, slug] = c.stable_key.split(":");
  const { data: p } = await db.from("api_providers").select("*").eq("provider_path", path!).limit(1).maybeSingle();
  if (!p) throw new Error("Proveedor de API no encontrado");
  const { call, animePath, episodePath, epNumber } = await import("./api/providers");
  type A = import("./api/providers").JimovAnime;
  type S = import("./api/providers").JimovServer;
  const a = await call<A>(db, p, animePath(p, slug!));
  const season = Math.max(1, ...eps.map((e) => e.season ?? 1));
  const missing = (a.episodes ?? []).filter((e) => !have.has(`${c.stable_key}:${epNumber(e)}`)).slice(0, 30);
  const out: DiscoveredEpisode[] = [];
  for (const e of missing) {
    const r = await call<S[] | { servers?: S[] }>(db, p, episodePath(e)).catch(() => [] as S[]);
    const servers = Array.isArray(r) ? r : r.servers ?? [];
    let urls = servers.map((s) => s.url).filter((u) => /^https:\/\//.test(u) && !/mega\.nz/.test(u));
    if (p.provider_path === "tioanime") urls = urls.filter((u) => /^https:\/\/(ok\.ru\/videoembed|www\.yourupload\.com\/embed)\//i.test(u));
    const n = epNumber(e);
    if (urls.length) out.push({ key: `${c.stable_key}:${n}`, season, number: n, title: `Capítulo ${n}`, url: null, playback: urls.slice(0, 30) });
  }
  return out;
}

/** Refreshes every series the admin marked for auto-sync. */
export async function refreshMarked() {
  const db = await admin();
  const { data } = await db.from("contents").select("id, auto_sync_days, auto_synced_at").eq("auto_sync", true);
  const results: { id: string; added: number; error?: string | undefined }[] = [];
  const today = localDay(new Date());
  const due = (data ?? []).filter((r) => {
    const days = (r.auto_sync_days ?? []) as number[];
    if (days.length && !days.includes(today.weekday)) return false;
    // Only once per chosen day (the hook runs every 5 hours).
    return !(days.length && r.auto_synced_at && localDay(new Date(r.auto_synced_at)).date === today.date);
  });
  for (const r of due) {
    try { results.push({ id: r.id, ...(await refreshContent(r.id)) }); }
    catch (e) { results.push({ id: r.id, added: 0, error: (e as Error).message }); }
  }
  return results;
}

/** Day in Honduras time (UTC-6): weekday 0=Sunday … 6=Saturday. */
export function localDay(d: Date) {
  const t = new Date(d.getTime() - 6 * 3600_000);
  return { weekday: t.getUTCDay(), date: t.toISOString().slice(0, 10) };
}
