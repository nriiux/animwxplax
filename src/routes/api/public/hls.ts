import { createFileRoute } from "@tanstack/react-router";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Content-Length, Content-Range" };

export const Route = createFileRoute("/api/public/hls")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { verifyProxy, proxyPath } = await import("@/lib/hls-proxy.server");
        const { isPlaylist, playlistUris, rewritePlaylist } = await import("@/lib/hls-rewrite");
        const target = await verifyProxy(new URL(request.url).searchParams);
        if (!target) return new Response("Forbidden", { status: 403, headers: CORS });

        const headers: Record<string, string> = { ...target.headers };
        const range = request.headers.get("range");
        if (range) headers["Range"] = range;
        let upstream: Response;
        try {
          upstream = await fetch(target.url, { headers, redirect: "follow" });
        } catch {
          return new Response("Upstream unavailable", { status: 502, headers: CORS });
        }
        if (!upstream.ok && upstream.status !== 206) return new Response("Upstream error", { status: upstream.status, headers: CORS });

        const type = upstream.headers.get("content-type") ?? "";
        const path = new URL(upstream.url || target.url).pathname.toLowerCase();
        const maybeText = /mpegurl|text\/|application\/json/i.test(type) || path.endsWith(".m3u8") || path.endsWith(".txt") || path.endsWith(".vtt");
        if (maybeText) {
          const text = await upstream.text();
          if (isPlaylist(text)) {
            const base = upstream.url || target.url;
            const uris = playlistUris(text, base);
            const map = new Map(await Promise.all(uris.map(async (u) => [u, await proxyPath(u, target.h)] as const)));
            return new Response(rewritePlaylist(text, base, map), {
              headers: { ...CORS, "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "no-store" },
            });
          }
          return new Response(text, {
            headers: { ...CORS, "Content-Type": path.endsWith(".vtt") || text.startsWith("WEBVTT") ? "text/vtt; charset=utf-8" : type || "text/plain" },
          });
        }

        const out = new Headers(CORS);
        for (const k of ["content-type", "content-length", "content-range", "accept-ranges"]) {
          const v = upstream.headers.get(k);
          if (v) out.set(k, v);
        }
        out.set("Cache-Control", "public, max-age=3600");
        return new Response(upstream.body, { status: upstream.status, headers: out });
      },
    },
  },
});
