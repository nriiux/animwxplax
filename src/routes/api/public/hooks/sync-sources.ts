import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/hooks/sync-sources")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const publishable = process.env["SUPABASE_PUBLISHABLE_KEY"];
        const apikey = request.headers.get("apikey");
        let authorized = !!publishable && apikey === publishable;
        if (!authorized) {
          const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
          authorized = (await authenticateCronRequest(request)) === null;
        }
        if (!authorized) return new Response("Unauthorized", { status: 401 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { runSync } = await import("@/lib/sync.server");
        // Refresh extension repositories first so new extensions/sources are registered.
        const { registerRepository } = await import("@/lib/repo.server");
        const { data: repos } = await supabaseAdmin.from("extension_repos").select("url");
        for (const r of repos ?? []) {
          try { await registerRepository(r.url); } catch { /* keep existing data, retry next run */ }
        }
        const { data: sources } = await supabaseAdmin.from("sources").select("id").eq("enabled", true);
        const results: { id: string; started: boolean; error?: string }[] = [];
        for (const s of sources ?? []) {
          try {
            results.push({ id: s.id, ...(await runSync(s.id)) });
          } catch (e) {
            results.push({ id: s.id, started: false, error: (e as Error).message });
          }
        }
        // Series the admin marked in "Sincronizar": rescan URL or query its API for new chapters.
        const { refreshMarked } = await import("@/lib/auto-sync.server");
        const marked = await refreshMarked().catch((e) => [{ id: "", added: 0, error: (e as Error).message }]);
        return Response.json({ ok: true, results, marked });
      },
    },
  },
});
