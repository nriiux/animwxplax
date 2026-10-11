import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const resolveServer3 = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ urls: z.array(z.string().url().max(2000)).max(12) }).parse(d))
  .handler(async ({ data }) => {
    const { resolveEmbed, proxied } = await import("./server3.server");
    for (const u of data.urls) {
      try {
        const r = await resolveEmbed(u);
        if (r) {
          const std = !/^https?:\/\/[^/]+:\d+/.test(r.url) || /:(80|443|8080|8443)\//.test(r.url);
          const srcs = std ? [r.url, proxied(r.url, r.referer)] : [r.url];
          return { ok: true as const, srcs, hls: r.hls };
        }
      } catch (e) { console.error("server3", u, (e as Error).message); }
    }
    return { ok: false as const, error: "Esta fuente no permite la reproducción integrada. Prueba con Servidor 1 o 2." };
  });
