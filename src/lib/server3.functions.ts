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
    if (srcs.length) return { ok: true as const, srcs };
    return { ok: false as const, error: "No se pudo obtener el video de Servidor 3." };
  });
