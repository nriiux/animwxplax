import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { ReactionSummary, Vote } from "./reactions";

type Key = { slug: string; episode: number; device: string };

export async function readReactions({ slug, episode, device }: Key): Promise<ReactionSummary> {
  const count = (value: number) => supabaseAdmin.from("episode_reactions").select("device_id", { count: "exact", head: true }).eq("slug", slug).eq("episode", episode).eq("value", value);
  const [likes, dislikes, mine] = await Promise.all([
    count(1), count(-1),
    supabaseAdmin.from("episode_reactions").select("value").eq("slug", slug).eq("episode", episode).eq("device_id", device).maybeSingle(),
  ]);
  if (likes.error || dislikes.error || mine.error) throw new Error("Could not read reactions");
  const v = mine.data?.value;
  return { likes: likes.count ?? 0, dislikes: dislikes.count ?? 0, mine: v === 1 ? "like" : v === -1 ? "dislike" : null };
}

export async function writeReaction(key: Key, vote: Vote): Promise<ReactionSummary> {
  const { slug, episode, device } = key;
  const { error } = vote
    ? await supabaseAdmin.from("episode_reactions").upsert({ slug, episode, device_id: device, value: vote === "like" ? 1 : -1, updated_at: new Date().toISOString() }, { onConflict: "slug,episode,device_id" })
    : await supabaseAdmin.from("episode_reactions").delete().eq("slug", slug).eq("episode", episode).eq("device_id", device);
  if (error) throw new Error("Could not save reaction");
  return readReactions(key);
}
