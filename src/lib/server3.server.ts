// Servidor 3: resolves fresh playback sources live from the AnimeAV API at play time.
// Independent of the playback_urls stored for Servidor 1/2. Provider-agnostic output shape.
import { getDetail, getEpisode, searchAnime } from "./animeav.server";

export type S3Kind = "hls" | "file" | "embed";
export type S3Source = { url: string; kind: S3Kind; lang: "sub" | "dub"; provider: string };

const BLOCKED = /zilla-networks\.com|animeav1\.uns\.bio|voe\.sx/i;
const kindOf = (u: string): S3Kind =>
  /\.m3u8(\?|$)/i.test(u) ? "hls" : /\.(mp4|webm|ogg|mov)(\?|$)/i.test(u) ? "file" : "embed";
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();

/** Adapter: AnimeAV embed list -> player sources. Prefers mirrors not already used by Servidor 1/2. */
export function adaptEmbeds(embeds: { name: string; url: string; type: string }[], used: string[]): S3Source[] {
  const usedSet = new Set(used.map((u) => u.replace(/#.*$/, "")));
  const ok = embeds.filter((e) => /^https:\/\//i.test(e.url) && !BLOCKED.test(e.url));
  const fresh = ok.filter((e) => !usedSet.has(e.url));
  const pick = fresh.length ? fresh : ok;
  const out: S3Source[] = pick.map((e) => ({
    url: e.url,
    kind: kindOf(e.url),
    lang: /dub|lat/i.test(e.type) ? "dub" : "sub",
    provider: e.name,
  }));
  const rank = { file: 0, hls: 1, embed: 2 } as const;
  const pref = (x: S3Source) => (/mp4upload/i.test(x.url) ? 0 : 1);
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || pref(a) - pref(b));
}

export async function resolveSlug(contentId: string, season: number | null, title: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("series").select("slug, season").eq("content_id", contentId);
  if (data?.length) {
    const exact = data.find((s) => (s.season ?? 1) === (season ?? 1));
    return (exact ?? data[0]!).slug;
  }
  // Content not imported from the API: look it up by title (and season, when > 1).
  const results = await searchAnime(title).catch(() => []);
  const want = norm(title);
  const hit = results.find((r) => norm(r.title) === want) ?? results.find((r) => norm(r.title).includes(want));
  if (!hit) return null;
  if (!season || season <= 1) return hit.slug;
  const seasonHit = results.find((r) => new RegExp(`\\b(${season}|season ${season}|temporada ${season})\\b`, "i").test(r.title) && norm(r.title).includes(want));
  if (seasonHit) return seasonHit.slug;
  const d = await getDetail(hit.slug).catch(() => null);
  return d ? hit.slug : null;
}

export async function fetchServer3(contentId: string, season: number | null, number: number, title: string, used: string[]) {
  const slug = await resolveSlug(contentId, season, title);
  if (!slug) return { status: "unavailable" as const, sources: [] as S3Source[] };
  try {
    const ep = await getEpisode(slug, number);
    const sources = adaptEmbeds(ep.embeds ?? [], used);
    return { status: sources.length ? ("ok" as const) : ("unavailable" as const), sources };
  } catch {
    return { status: "error" as const, sources: [] as S3Source[] };
  }
}
