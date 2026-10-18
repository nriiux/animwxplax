import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { z } from "zod";

export const Route = createFileRoute("/api/public/jobs/airing-sync")({
  server: { handlers: { POST: async ({ request }) => {
    const failure = await authenticateCronRequest(request);
    if (failure) return failure;
    const parsed = z.object({ kind: z.enum(["scan", "research"]) }).strict().safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid job" }, { status: 400 });
    const { runAiringTick, researchReleases } = await import("@/lib/airing.server");
    const work = () => parsed.data.kind === "scan" ? runAiringTick() : researchReleases();
    const background = (request as Request & { waitUntil?: (task: Promise<unknown>) => void }).waitUntil;
    if (background) {
      background(work().catch((error) => { console.error("Airing job failed", error instanceof Error ? error.message : "Unknown failure"); }));
      return Response.json({ accepted: true });
    }
    await work();
    return Response.json({ ok: true });
  } } },
});