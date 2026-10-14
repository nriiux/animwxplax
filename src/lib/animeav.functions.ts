import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const token = z.string().min(10).max(2000);
const slug = z.string().trim().min(1).max(200).regex(/^[a-z0-9-]+$/i);

async function guard(t: string) {
  const { requireAdmin } = await import("./admin-auth.server");
  requireAdmin(t);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const apiSearch = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, q: z.string().trim().min(1).max(120), includeRejected: z.boolean().optional() }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { searchAnime, buildGroups } = await import("./animeav.server");
    try {
      const results = await searchAnime(data.q);
      if (!results.length) return { ok: true as const, groups: [], hidden: 0 };
      let groups = await buildGroups(results);
      const { data: rej } = await db.from("api_rejections").select("group_key");
      const rejected = new Set((rej ?? []).map((r) => r.group_key));
      const before = groups.length;
      if (!data.includeRejected) groups = groups.filter((g) => !rejected.has(g.key));
      const slugs = groups.flatMap((g) => g.seasons.map((s) => s.slug));
      const { data: have } = slugs.length ? await db.from("series").select("slug").eq("source", "animeav1").in("slug", slugs) : { data: [] };
      const added = new Set((have ?? []).map((h) => h.slug));
      return {
        ok: true as const,
        hidden: before - groups.length,
        groups: groups.map((g) => ({ ...g, rejected: rejected.has(g.key), seasons: g.seasons.map((s) => ({ ...s, added: added.has(s.slug) })) })),
      };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message || "AnimeAV no responde" };
    }
  });

/** Imports one chunk of a season's episodes; the client loops until done. */
export const apiImportChunk = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ token, groupKey: slug, groupTitle: z.string().min(1).max(300), slug, season: z.number().int().min(1).max(99), from: z.number().int().min(0).max(5000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { getDetail, getEpisode, playbackFrom } = await import("./animeav.server");
    const [group, d] = await Promise.all([getDetail(data.groupKey), data.slug === data.groupKey ? null : getDetail(data.slug)]);
    const det = d ?? group;
    if (!det.episodes?.length) throw new Error("La temporada no tiene capítulos disponibles");
    const eps = [...det.episodes].sort((a, b) => a.number - b.number);
    const chunk = eps.slice(data.from, data.from + 10);
    const loaded = await Promise.all(chunk.map(async (e) => ({ e, embeds: await getEpisode(det.slug, e.number).then((x) => x.embeds ?? []).catch(() => []) })));
    const failed = loaded.filter((x) => !x.embeds.length).map((x) => x.e.number);

    let { data: src } = await db.from("sources").select("id").eq("url", "https://animeav1.com").maybeSingle();
    if (!src) {
      const ins = await db.from("sources").insert({ name: "AnimeAV (API)", url: "https://animeav1.com", enabled: false }).select("id").single();
      if (ins.error) throw new Error(ins.error.message);
      src = ins.data;
    }
    const { saveDiscovery } = await import("./sync.server");
    await saveDiscovery(
      src.id,
      {
        contents: [{
          key: `animeav:${data.groupKey}`,
          title: data.groupTitle,
          description: group.synopsis,
          cover: group.cover,
          url: null,
          kind: /movie|pel/i.test(group.type) ? "movie" : "series",
          episodes: loaded.filter((x) => x.embeds.length).map((x) => ({
            key: `animeav:${det.slug}:${x.e.number}`,
            season: data.season,
            number: x.e.number,
            title: `Capítulo ${x.e.number}`,
            url: null,
            playback: playbackFrom(x.embeds),
          })),
        }],
        warnings: [],
        pagesFetched: chunk.length,
      },
      { notify: data.from === 0 },
    );
    const next = data.from + chunk.length;
    const done = next >= eps.length;
    if (done) {
      const { data: c } = await db.from("contents").select("id").eq("source_id", src.id).eq("stable_key", `animeav:${data.groupKey}`).single();
      const { error } = await db.from("series").upsert(
        { slug: det.slug, source: "animeav1", title: det.title, image: det.cover, content_id: c?.id ?? null, season: data.season, last_episode_seen: eps[eps.length - 1]?.number ?? null, updated_at: new Date().toISOString() },
        { onConflict: "slug,source" },
      );
      if (error) throw new Error(error.message);
    }
    return { next, total: eps.length, done, failed };
  });

export const apiReject = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, groupKey: slug, title: z.string().min(1).max(300), slugs: z.array(slug).max(50) }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { error } = await db.from("api_rejections").upsert({ group_key: data.groupKey, title: data.title, slugs: data.slugs }, { onConflict: "group_key" });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const apiRejectedKeys = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { data: rows } = await db.from("api_rejections").select("group_key");
    return (rows ?? []).map((r) => r.group_key);
  });
