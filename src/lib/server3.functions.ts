import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Servidor 3: resolves every stored source in parallel and returns an ordered list of playable candidates
// (direct and/or signed pass-through) plus the original embeds as a last-resort in-app fallback.
export const resolveServer3 = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ urls: z.array(z.string().url().max(2000)).max(12) }).parse(d))
  .handler(async ({ data }) => {
    const { resolveEmbed, proxied, needsProxy } = await import("./server3.server");
    const results = await Promise.all(
      data.urls.map(async (u) => {
        try { return await resolveEmbed(u); }
        catch (e) { console.error("server3", u, (e as Error).message); return null; }
      }),
    );
    const srcs: { src: string; hls: boolean }[] = [];
    for (const r of results) {
      if (!r) continue;
      const p = { src: proxied(r.url, r.referer), hls: r.hls };
      const d = { src: r.url, hls: r.hls };
      // Hosts that require their own Referer (or use non-standard ports) only work through the pass-through.
      if (needsProxy(r.url)) srcs.push(p);
      else srcs.push(d, p);
    }
    // Original embeds as the final in-app fallback, ones whose media we could resolve first.
    const embeds = data.urls
      .filter((u) => !/\.(m3u8|mp4|webm)(\?|$)/i.test(u))
      .sort((a, b) => Number(!results[data.urls.indexOf(a)]) - Number(!results[data.urls.indexOf(b)]));
    if (srcs.length || embeds.length) return { ok: true as const, srcs, embeds };
    return { ok: false as const, error: "No hay fuentes disponibles para este capítulo." };
  });
