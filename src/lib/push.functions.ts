import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const sub = z.object({
  endpoint: z.string().url().max(1000).refine((u) => u.startsWith("https://"), "https only"),
  p256dh: z.string().min(20).max(200),
  auth: z.string().min(8).max(100),
  lang: z.string().min(2).max(5),
});

export const getVapidKey = createServerFn({ method: "GET" }).handler(async () => process.env["VAPID_PUBLIC_KEY"] ?? "");

export const subscribePush = createServerFn({ method: "POST" })
  .inputValidator((d) => sub.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("push_subscriptions").upsert(data, { onConflict: "endpoint" });
    if (error) throw new Error("Could not save subscription");
    return { ok: true };
  });

export const unsubscribePush = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ endpoint: z.string().url().max(1000) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("push_subscriptions").delete().eq("endpoint", data.endpoint);
    return { ok: true };
  });
