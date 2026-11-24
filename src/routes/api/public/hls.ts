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
        // Large MP4 files served as octet-stream (MP4Upload) must stream, never be buffered in memory.
        const mp4File = path.endsWith(".mp4") && !/mpegurl|text\//i.test(type);
        const maybeText = !mp4File && (/mpegurl|text\/|json|javascript|image\/|octet-stream/i.test(type) || path.endsWith(".m3u8") || path.endsWith(".txt") || path.endsWith(".vtt"));
        if (maybeText) {
          // Sources disguise MPEG-TS segments as .html/.js/.css/.txt: sniff bytes instead of trusting the type.
          const buf = new Uint8Array(await upstream.arrayBuffer());
          if (buf[0] === 0x47 || (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70)) {
            const bin = new Headers(CORS);
            bin.set("Content-Type", buf[0] === 0x47 ? "video/mp2t" : "video/mp4");
            bin.set("Cache-Control", "public, max-age=3600");
            for (const k of ["content-range", "accept-ranges"]) { const v = upstream.headers.get(k); if (v) bin.set(k, v); }
            return new Response(buf, { status: upstream.status, headers: bin });
          }
          const text = new TextDecoder().decode(buf);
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
        if (mp4File && !/video\//i.test(type)) out.set("content-type", "video/mp4");
        out.set("Cache-Control", "public, max-age=3600");
        return new Response(upstream.body, { status: upstream.status, headers: out });
      },
    },
  },
});
