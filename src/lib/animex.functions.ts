import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type NativeSource = {
  provider: string; language: string; type: "hls" | "mp4"; src: string;
  subtitles: { label: string; src: string }[];
};
export type NativeResult = { ok: true; title: string | null; sources: NativeSource[] } | { ok: false; reason: "no-sources" | "error"; message: string };

const SPANISH = /(^|[^a-z])(es|spa|spanish|español|espanol|castellano|latino)([^a-z]|$)/i;

// Per-instance memory of resolved chapters, so repeat visitors skip the AnimeX lookup entirely.
const CACHE_OK_MS = 10 * 60_000;
const CACHE_MISS_MS = 30_000;
const cache = new Map<string, { until: number; value: NativeResult }>();
const remember = (key: string, value: NativeResult): NativeResult => {
  if (value.ok || value.reason === "no-sources") {
    if (cache.size >= 400) { const first = cache.keys().next().value; if (first !== undefined) cache.delete(first); }
    cache.set(key, { until: Date.now() + (value.ok ? CACHE_OK_MS : CACHE_MISS_MS), value });
  }
  return value;
};

/** Native-player sources: AnimeX streams wrapped in the signed proxy so required Referer headers are sent. */
export const getNativeStream = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug: z.string().min(1).max(200), anilistId: z.number().int().positive(), episode: z.number().positive(), fresh: z.boolean().optional() }).parse(d))
  .handler(async ({ data }): Promise<NativeResult> => {
    const key = `${data.anilistId}:${data.episode}`;
    const hit = cache.get(key);
    // "fresh" asks AnimeX again: links whose access expired must not be served from memory.
    if (!data.fresh && hit && hit.until > Date.now()) return hit.value;
    return remember(key, await resolveNative(data));
  });

async function resolveNative(data: { slug: string; anilistId: number; episode: number }): Promise<NativeResult> {
    const { encodeHeaders, proxyPath } = await import("@/lib/hls-proxy.server");
    let body: any = null;
    let status = 0;
    try {
      const urls = [
        `https://animexapi.lovable.app/api/anime/${data.anilistId}/${data.episode}`,
        `https://animexapi.lovable.app/api/anime/${encodeURIComponent(data.slug)}/${data.anilistId}/${data.episode}`,
      ];
      // Race both routes; the first successful answer wins so a slow route never adds wait time.
      const attempt = async (url: string) => {
        const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9_000) });
        const b = await res.json().catch(() => null);
        if (res.ok && b?.success) return { status: res.status, body: b };
        throw Object.assign(new Error("miss"), { status: res.status, body: b });
      };
      try {
        const r = await Promise.any(urls.map(attempt));
        status = r.status; body = r.body;
      } catch (e: any) {
        const last = e?.errors?.find((x: any) => x?.status) ?? null;
        if (last) { status = last.status; body = last.body; }
      }
      // AnimeX sometimes answers "no sources" for a chapter it does have: confirm once before believing it.
      if (status === 404) {
        await new Promise((r) => setTimeout(r, 500));
        const again = await attempt(urls[1] ?? "").catch(() => null);
        if (again) { status = again.status; body = again.body; }
      }
      if (!status) throw new Error("unreachable");
    } catch {
      return { ok: false, reason: "error", message: "No se pudo conectar con el servidor de video." };
    }
    if (status === 404) return { ok: false, reason: "no-sources", message: String(body?.message ?? "No streaming sources available for this episode") };
    if (!body?.success) return { ok: false, reason: "error", message: String(body?.message ?? "Error al obtener el episodio.") };

    const embeds: any[] = Array.isArray(body.data?.embeds) ? body.data.embeds : [];
    const sources: NativeSource[] = [];
    for (const e of embeds) {
      const type = String(e.type ?? "").toLowerCase();
      if ((type !== "hls" && type !== "mp4") || typeof e.url !== "string") continue;
      const h = encodeHeaders(e.headers);
      const subs = (Array.isArray(e.subtitles) ? e.subtitles : []).filter((s: any) => typeof s?.url === "string").sort((a: any, b: any) => Number(SPANISH.test(`${b.lang ?? ""} ${b.label ?? ""}`)) - Number(SPANISH.test(`${a.lang ?? ""} ${a.label ?? ""}`)));
      sources.push({
        provider: String(e.providerId ?? e.name ?? "server"),
        language: String(e.language ?? "sub"),
        type: type as "hls" | "mp4",
        src: await proxyPath(e.url, h),
        subtitles: await Promise.all(subs.map(async (s: any) => ({ label: String(s.label ?? s.lang ?? "Subtítulos"), src: await proxyPath(s.url, h) }))),
      });
    }
    if (!sources.length) return { ok: false, reason: "no-sources", message: "No streaming sources available for this episode" };
    return { ok: true, title: body.data?.title ?? null, sources };
}
