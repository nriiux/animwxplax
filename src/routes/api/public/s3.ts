import { createFileRoute } from "@tanstack/react-router";

// Signed media pass-through for Server 3. Only URLs signed by resolveServer3 are fetched.
export const Route = createFileRoute("/api/public/s3")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { sign, proxied } = await import("@/lib/server3.server");
        const q = new URL(request.url).searchParams;
        const u = q.get("u") ?? "", r = q.get("r") ?? "", s = q.get("s") ?? "";
        if (!/^https?:\/\//i.test(u) || sign(u, r) !== s) return new Response("Forbidden", { status: 403 });
        const h: Record<string, string> = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1" };
        if (r) { h["referer"] = r; h["origin"] = new URL(r).origin; }
        const range = request.headers.get("range");
        if (range) h["range"] = range;
        let up: Response;
        try { up = await fetch(u, { headers: h, redirect: "follow", signal: AbortSignal.timeout(20000) }); }
        catch { return new Response("Upstream unavailable", { status: 502, headers: { "access-control-allow-origin": "*" } }); }
        const ct = up.headers.get("content-type") ?? "";
        const out = new Headers({ "access-control-allow-origin": "*", "cache-control": "private, max-age=300" });
        if (/mpegurl/i.test(ct) || /\.m3u8(\?|$)/i.test(u)) {
          const base = up.url || u;
          const txt = await up.text();
          const fix = (x: string) => proxied(new URL(x, base).toString(), r);
          const body = txt.split("\n").map((l) => {
            const t = l.trim();
            if (!t) return l;
            if (t.startsWith("#")) return l.replace(/URI="([^"]+)"/g, (_m, x) => `URI="${fix(x)}"`);
            return fix(t);
          }).join("\n");
          out.set("content-type", "application/vnd.apple.mpegurl");
          return new Response(body, { status: up.status, headers: out });
        }
        for (const k of ["content-type", "content-length", "content-range", "accept-ranges"]) {
          const v = up.headers.get(k); if (v) out.set(k, v);
        }
        // Some hosts send octet-stream; iOS Safari refuses to play that as video.
        if (!/^video\//i.test(ct)) {
          const ext = /\.webm(\?|$)/i.test(u) ? "video/webm" : /\.mp4(\?|$)/i.test(u) || /octet-stream/i.test(ct) ? "video/mp4" : "";
          if (ext) out.set("content-type", ext);
        }
        if (!out.has("accept-ranges")) out.set("accept-ranges", "bytes");
        return new Response(up.body, { status: up.status, headers: out });
      },
    },
  },
});
