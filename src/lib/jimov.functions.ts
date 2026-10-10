import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const token = z.string().min(10).max(2000);
const id = z.string().uuid();

async function guard(t: string) {
  const { requireAdmin } = await import("./admin-auth.server");
  requireAdmin(t);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function provider(db: Awaited<ReturnType<typeof guard>>, pid: string) {
  const { data, error } = await db.from("api_providers").select("*").eq("id", pid).single();
  if (error || !data) throw new Error("Proveedor no encontrado");
  return data;
}

export const jimovProviders = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const [{ data: providers }, { data: logs }] = await Promise.all([
      db.from("api_providers").select("*").order("priority"),
      db.from("api_logs").select("*").order("created_at", { ascending: false }).limit(50),
    ]);
    return { providers: providers ?? [], logs: logs ?? [] };
  });

export const jimovSaveProvider = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({
      token, id,
      base_url: z.string().trim().url().max(300).refine((u) => /^https:\/\//.test(u) && !/herokuapp/i.test(u), "URL https no válida"),
      provider_path: z.enum(["animelatinohd", "tioanime", "animeflv", "anikoto"]),
      priority: z.number().int().min(1).max(99),
      active: z.boolean(),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const { error } = await db.from("api_providers").update({ base_url: data.base_url.replace(/\/+$/, ""), provider_path: data.provider_path, priority: data.priority, active: data.active }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const jimovTest = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, id }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const p = await provider(db, data.id);
    let ok = false;
    if (p.provider_path === "anikoto") {
      const r = await fetch(p.base_url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
      ok = !!r && r.status < 500;
    } else {
      const { call, animePath, TEST_SLUG } = await import("./api/providers");
      ok = await call<{ name?: string }>(db, p, animePath(p, TEST_SLUG)).then((x) => !!x?.name).catch(() => false);
    }
    const last_status = ok ? "up" : "down";
    const last_checked_at = new Date().toISOString();
    await db.from("api_providers").update({ last_status, last_checked_at }).eq("id", p.id);
    return { last_status, last_checked_at };
  });

export const jimovSearch = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, providerId: id, q: z.string().trim().min(1).max(120) }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const p = await provider(db, data.providerId);
    const { call, searchPath, slugFromUrl } = await import("./api/providers");
    try {
      const r = await call<{ results?: { name: string; image?: string; url: string; type?: string }[] }>(db, p, searchPath(p, data.q));
      const results = (r.results ?? []).filter((x) => x.url.startsWith("/anime/")).slice(0, 30).map((x) => ({ name: x.name, image: x.image ?? null, slug: slugFromUrl(x.url) }));
      const keys = results.map((x) => `jimov:${p.provider_path}:${x.slug}`);
      const { data: have } = keys.length ? await db.from("contents").select("stable_key").in("stable_key", keys) : { data: [] };
      const added = new Set((have ?? []).map((h) => h.stable_key));
      return { ok: true as const, results: results.map((x) => ({ ...x, added: added.has(`jimov:${p.provider_path}:${x.slug}`) })) };
    } catch (e) {
      return { ok: false as const, error: `${p.name}: ${(e as Error).message}` };
    }
  });

/** Imports episodes in chunks of 8; the client loops until done. */
export const jimovImportChunk = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, providerId: id, slug: z.string().regex(/^[a-z0-9-]+$/i).max(200), season: z.number().int().min(1).max(99), from: z.number().int().min(0).max(5000) }).parse(d))
  .handler(async ({ data }) => {
    const db = await guard(data.token);
    const p = await provider(db, data.providerId);
    const { call, animePath, episodePath, epNumber } = await import("./api/providers");
    type A = import("./api/providers").JimovAnime;
    type S = import("./api/providers").JimovServer;
    const a = await call<A>(db, p, animePath(p, data.slug));
    const eps = [...(a.episodes ?? [])].sort((x, y) => epNumber(x) - epNumber(y));
    if (!eps.length) throw new Error("La serie no tiene capítulos disponibles");
    const chunk = eps.slice(data.from, data.from + 8);
    const loaded = await Promise.all(chunk.map(async (e) => {
      const r = await call<S[] | { servers?: S[] }>(db, p, episodePath(e)).catch(() => []);
      const servers = Array.isArray(r) ? r : r.servers ?? [];
      let urls = servers.map((s) => s.url).filter((u) => /^https:\/\//.test(u) && !/mega\.nz/.test(u));
      if (p.provider_path === "tioanime") urls = urls.filter((u) => /^https:\/\/v\.tioanime\.com\/embed\.php/i.test(u));
      return { n: epNumber(e), urls };
    }));
    const failed = loaded.filter((x) => !x.urls.length).map((x) => x.n);
    const srcUrl = `${p.base_url}/anime/${p.provider_path}`;
    let { data: src } = await db.from("sources").select("id").eq("url", srcUrl).maybeSingle();
    if (!src) {
      const ins = await db.from("sources").insert({ name: `${p.name} (API)`, url: srcUrl, enabled: false }).select("id").single();
      if (ins.error) throw new Error(ins.error.message);
      src = ins.data;
    }
    const key = `jimov:${p.provider_path}:${data.slug}`;
    const { saveDiscovery } = await import("./sync.server");
    await saveDiscovery(src.id, {
      contents: [{
        key, title: a.name, description: a.synopsis ?? null, cover: a.image?.url ?? null, url: null,
        kind: /movie|pel/i.test(a.type ?? "") ? "movie" : "series",
        episodes: loaded.filter((x) => x.urls.length).map((x) => ({ key: `${key}:${x.n}`, season: data.season, number: x.n, title: `Capítulo ${x.n}`, url: null, playback: x.urls.slice(0, 30) })),
      }],
      warnings: [], pagesFetched: chunk.length,
    }, { notify: data.from === 0 });
    const next = data.from + chunk.length;
    return { next, total: eps.length, done: next >= eps.length, failed };
  });
