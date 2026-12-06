// Pure server-waterfall logic for ZenPlayer, kept separate so the fallback order is testable.
export type TierKey = "aniflow" | "animex" | "tio" | "animes" | "latam";
export type WSource = { id: string; lang: "sub" | "dub" };
export type WTier<S extends WSource = WSource> = { key: TierKey; name: string; sources: S[]; state: "idle" | "pending" | "ready" | "out" };

export const TIO_ID = "tioanime";
export const PROVIDER_PRIORITY_GRACE_MS = 4_000;
export const WATERFALL_ORDER: readonly TierKey[] = ["aniflow", "animes", "animex", "tio", "latam"];
export const tierOf = (id: string): TierKey => id === TIO_ID ? "tio" : id.startsWith("aniflow:") ? "aniflow" : id.startsWith("animes:") ? "animes" : id.startsWith("latam:") ? "latam" : "animex";

/**
 * Walks the tiers in order: waits on a loading tier, skips tiers that are out (and AnimeX while it is slow),
 * Manual selections stay locked; only automatic selections may fall through to another source.
 */
export function chooseSource<S extends WSource>(tiers: WTier<S>[], opts: { pick: string | null; failed: Set<string>; slow: boolean; preferred: string; manualPick?: string }) {
  const alive = (t: WTier<S>) => t.sources.filter((s) => !opts.failed.has(s.id));
  if (opts.manualPick) {
    const selected = tiers.find((t) => t.key === tierOf(opts.manualPick ?? ""));
    const current = selected ? alive(selected).find((s) => s.id === opts.manualPick)
      ?? (opts.manualPick.endsWith(":auto") ? alive(selected)[0] : null) ?? null : null;
    return { current, waiting: selected && !current && (selected.state === "pending" || selected.state === "idle") ? selected : null };
  }
  const firstOf = (t: WTier<S>) => {
    const ok = alive(t);
    return (t.key === "animex" ? ok.find((s) => s.id.startsWith(opts.preferred + ":")) : undefined) ?? ok.find((s) => s.lang === "sub") ?? ok[0] ?? null;
  };
  let waiting: WTier<S> | null = null;
  let auto: S | null = null;
  const ordered = [...tiers].sort((a, b) => WATERFALL_ORDER.indexOf(a.key) - WATERFALL_ORDER.indexOf(b.key));
  for (const t of ordered) {
    if (t.state === "ready") { auto = firstOf(t); if (auto) break; continue; }
    if (t.state === "out") continue;
    waiting ??= t;
    // After the grace period, a ready backup may start without waiting for a slow priority.
    if (!opts.slow) break;
  }
  const pick = opts.pick;
  const picked = pick ? tiers.find((t) => t.key === tierOf(pick)) ?? null : null;
  if (opts.pick && picked && picked.state !== "out" && !(picked.state === "pending" && opts.slow)) {
    const current = alive(picked).find((s) => s.id === opts.pick) ?? (picked.state === "ready" ? firstOf(picked) : null);
    return { current, waiting: !current && picked.state !== "ready" ? picked : waiting };
  }
  return { current: auto, waiting };
}
