import { findHdCover } from "./cover-lookup.server";

type Row = { id: string; title: string; hd_cover_url?: string | null; hd_checked_at?: string | null };

// Finds and stores a Full HD cover for rows that were never checked. Only writes server-found URLs.
export async function fillHdCovers<T extends Row>(rows: T[], max = 4): Promise<T[]> {
  const todo = rows.filter((r) => !r.hd_checked_at).slice(0, max);
  if (!todo.length) return rows;
  let admin: any = null;
  try { admin = (await import("@/integrations/supabase/client.server")).supabaseAdmin; } catch { /* no admin key */ }
  await Promise.all(todo.map(async (r) => {
    const url = await findHdCover(r.title).catch(() => null);
    r.hd_cover_url = url;
    r.hd_checked_at = new Date().toISOString();
    if (admin) await admin.from("contents").update({ hd_cover_url: url, hd_checked_at: r.hd_checked_at }).eq("id", r.id).then(() => null, () => null);
  }));
  return rows;
}
