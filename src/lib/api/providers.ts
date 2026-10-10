// Single layer for JIMOV provider calls. Server-only: import dynamically inside server fn handlers.
import type { SupabaseClient } from "@supabase/supabase-js";

export type Provider = { id: string; name: string; base_url: string; provider_path: string; audio: string; priority: number; active: boolean };
export type JimovServer = { name: string; url: string; file_url?: string };
export type JimovEpisode = { num?: number; number?: number; name?: string; url: string; servers?: JimovServer[] };
export type JimovAnime = {
  name: string; synopsis?: string; alt_name?: string[]; image?: { url?: string; banner?: string };
  genres?: string[]; type?: string; status?: string; episodes?: JimovEpisode[];
};
export type JimovResult = { name: string; image?: string; url: string; type?: string };

export const TEST_SLUG = "wonder-egg-priority";
const cache = new Map<string, { at: number; v: unknown }>();
const TTL = 15 * 60 * 1000;

export async function call<T>(db: SupabaseClient, p: Provider, path: string): Promise<T> {
  const key = p.base_url + path;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.v as T;
  let lastErr: Error = new Error("Sin respuesta");
  for (let attempt = 0; attempt < 2; attempt++) {
    const t0 = Date.now();
    let status: number | null = null;
    try {
      const r = await fetch(key, { signal: AbortSignal.timeout(15000), headers: { accept: "application/json" } });
      status = r.status;
      const text = await r.text();
      await log(db, p.name, path, status, Date.now() - t0, text ? null : "respuesta vacía");
      if (!r.ok) throw new Error(`HTTP ${status}`);
      if (!text.trim()) throw new Error("Respuesta vacía");
      const v = JSON.parse(text) as T;
      cache.set(key, { at: Date.now(), v });
      return v;
    } catch (e) {
      lastErr = e as Error;
      if (status === null) await log(db, p.name, path, null, Date.now() - t0, lastErr.message);
      if (status === 404) break;
    }
  }
  throw lastErr;
}

async function log(db: SupabaseClient, provider: string, endpoint: string, status: number | null, latency: number, note: string | null) {
  await db.from("api_logs").insert({ provider, endpoint, status, latency_ms: latency, note });
}

const rel = (u: string) => u.replace(/^https?:\/\/[^/]+/, "");
export const animePath = (p: Provider, slug: string) => `/anime/${p.provider_path}/name/${encodeURIComponent(slug)}`;
export const searchPath = (p: Provider, q: string) => `/anime/${p.provider_path}/filter?title=${encodeURIComponent(q)}`;
/** Episode path always comes from episodes[].url — never hand-built. */
export const episodePath = (e: JimovEpisode) => rel(e.url);
export const slugFromUrl = (u: string) => rel(u).split("/").filter(Boolean).pop() ?? "";
export const epNumber = (e: JimovEpisode) => Number(e.num ?? e.number ?? (e.url.match(/-(\d+)\/?$/)?.[1] ?? 0));
