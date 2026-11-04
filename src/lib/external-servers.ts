/** Extra backup players (Desu via JKAnime API, ani.pm via Animom API). Both APIs allow CORS, so they are called from the browser. */

const JK = "https://jkanimeapi.lovable.app";
const ANIMOM = "https://animomapi.lovable.app";
const SLUG_KEY = "anivell:jk-slugs";

export type ExtTrack = { lang: "sub" | "dub"; url: string };
export type ExtResult = { tracks: ExtTrack[]; allow: string };

export class ExtUnavailable extends Error {}

async function getJson(url: string): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: ctrl.signal });
    const body = await res.json().catch(() => null);
    return res.ok ? body : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function readSlugs(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SLUG_KEY) ?? "{}") ?? {}; } catch { return {}; }
}
function saveSlug(key: string, slug: string) {
  try { localStorage.setItem(SLUG_KEY, JSON.stringify({ ...readSlugs(), [key]: slug })); } catch { /* storage full or blocked */ }
}

function desuFrom(body: any): string | null {
  if (!body?.success) return null;
  const servers: any[] = Array.isArray(body.data?.servers) ? body.data.servers : [];
  const s = servers.find((x) => String(x?.server ?? "").toLowerCase().includes("desu") && x?.type === "embed" && typeof x?.url === "string");
  return s?.url ?? null;
}

const jkEpisode = (slug: string, ep: number) => getJson(`${JK}/api/jk/anime/${encodeURIComponent(slug)}/${ep}`);

/** Desu: try the saved/AnimeX slug first, then resolve the JKAnime slug by title. */
export async function resolveDesu(appSlug: string, episode: number, title: string): Promise<ExtResult> {
  const known = readSlugs()[appSlug] ?? appSlug;
  let url = desuFrom(await jkEpisode(known, episode));
  if (!url && title.trim()) {
    const found = await getJson(`${JK}/api/jk/search?q=${encodeURIComponent(title.trim())}`);
    const slug: string | undefined = Array.isArray(found?.data) ? found.data[0]?.slug : undefined;
    if (slug) {
      saveSlug(appSlug, slug);
      if (slug !== known) url = desuFrom(await jkEpisode(slug, episode));
    }
  }
  if (!url) throw new ExtUnavailable("desu");
  return { tracks: [{ lang: "sub", url }], allow: "autoplay; fullscreen; picture-in-picture; encrypted-media" };
}

function anipmFrom(body: any): ExtResult | null {
  if (!body?.success || body?.error) return null;
  const d = body.data ?? {};
  const embeds: any[] = Array.isArray(d.embeds) ? d.embeds : [];
  // Prefer the main AniList-based embeds; fall back to any entry.
  const main = embeds.filter((e) => e?.name === "ani.pm");
  const pool = main.length ? main : embeds;
  const tracks: ExtTrack[] = [];
  for (const lang of ["sub", "dub"] as const) {
    const e = pool.find((x) => x?.type === lang && typeof x?.url === "string");
    if (e) tracks.push({ lang, url: e.url });
  }
  if (!tracks.length && typeof d.player?.iframeUrl === "string") tracks.push({ lang: "sub", url: d.player.iframeUrl });
  if (!tracks.length) return null;
  return { tracks, allow: d.player?.allow || "autoplay; fullscreen; picture-in-picture" };
}

const animomEpisode = (id: number, ep: number) => getJson(`${ANIMOM}/api/anime/${id}/${id}/${ep}?subtitles=Spanish`);

/** ani.pm: use the AniList id directly, then fall back to a title search. */
export async function resolveAniPm(anilistId: number, episode: number, title: string): Promise<ExtResult> {
  let r = anilistId > 0 ? anipmFrom(await animomEpisode(anilistId, episode)) : null;
  if (!r && title.trim()) {
    const found = await getJson(`${ANIMOM}/api/search?q=${encodeURIComponent(title.trim())}`);
    const id = Number(found?.data?.media?.[0]?.anilistId);
    if (id > 0 && id !== anilistId) r = anipmFrom(await animomEpisode(id, episode));
  }
  if (!r) throw new ExtUnavailable("anipm");
  return r;
}
