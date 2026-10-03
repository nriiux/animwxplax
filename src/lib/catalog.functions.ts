import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export type CatalogItem = {
  id: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  kind: string;
  episodeCount: number;
};

export const listCatalog = createServerFn({ method: "GET" }).handler(async (): Promise<CatalogItem[]> => {
  const { data, error } = await publicClient()
    .from("contents")
    .select("id, title, description, cover_url, kind, updated_at, episodes(count)")
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error) {
    console.error(error);
    return [];
  }
  return (data ?? []).map((c) => ({
    id: c.id,
    title: c.title,
    description: c.description,
    cover_url: c.cover_url,
    kind: c.kind,
    episodeCount: (c.episodes as unknown as { count: number }[])?.[0]?.count ?? 0,
  }));
});

export const getCatalogItem = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = publicClient();
    const { data: content, error } = await db
      .from("contents")
      .select("id, title, description, cover_url, kind")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error("Could not load content");
    if (!content) return null;
    const { data: episodes } = await db
      .from("episodes")
      .select("id, season, number, title, sort_order")
      .eq("content_id", data.id)
      .order("sort_order")
      .limit(3000);
    return { ...content, episodes: episodes ?? [] };
  });
