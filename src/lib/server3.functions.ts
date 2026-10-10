import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Public: returns only playable embed/stream URLs for one episode (no private data). */
export const getServer3Sources = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { fetchServer3 } = await import("./server3.server");
    const { chapterNumber } = await import("./chapter-number");
    const { data: ep } = await supabaseAdmin
      .from("episodes").select("id, content_id, season, number, title, url, stable_key, playback_urls").eq("id", data.id).maybeSingle();
    if (!ep) return { status: "unavailable" as const, sources: [] };
    const { data: c } = await supabaseAdmin.from("contents").select("title").eq("id", ep.content_id).maybeSingle();
    const n = Number(ep.number ?? chapterNumber(ep as never));
    if (!Number.isFinite(n) || n <= 0) return { status: "unavailable" as const, sources: [] };
    const used = Array.isArray(ep.playback_urls) ? (ep.playback_urls as string[]) : [];
    return fetchServer3(ep.content_id, ep.season, n, c?.title ?? "", used);
  });
