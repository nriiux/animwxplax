// Pure server-waterfall logic for ZenPlayer, kept separate so the fallback order is testable.
export type TierKey = "aniflow" | "animex" | "tio" | "animes" | "latam";
export type WSource = { id: string; lang: "sub" | "dub"; subtitles?: { label: string }[] };
export type WTier<S extends WSource = WSource> = { key: TierKey; name: string; sources: S[]; state: "idle" | "pending" | "ready" | "out" };

export const TIO_ID = "tioanime";
export const PROVIDER_PRIORITY_GRACE_MS = 4_000;
export const WATERFALL_ORDER: readonly TierKey[] = ["animex", "aniflow", "animes", "tio", "latam"];
export const tierOf = (id: string): TierKey => id === TIO_ID ? "tio" : id.startsWith("aniflow:") ? "aniflow" : id.startsWith("animes:") ? "animes" : id.startsWith("latam:") ? "latam" : "animex";

/** Backups stay asleep while AnimeX answers; they wake only when it has nothing playable or the viewer chose one. */
export const backupsNeeded = (animex: WTier["state"], manualPick: string): boolean =>
  animex === "out" || (!!manualPick && tierOf(manualPick) !== "animex");

/**
 * Walks the tiers in order: waits on a loading tier, skips tiers that are out (and AnimeX while it is slow),
 * Manual selections stay locked while loading; confirmed failures fall back automatically.
 */
export function chooseSource<S extends WSource>(tiers: WTier<S>[], opts: { pick: string | null; failed: Set<string>; slow: boolean; preferred: string; manualPick?: string }) {
  const alive = (t: WTier<S>) => t.sources.filter((s) => !opts.failed.has(s.id));
  if (opts.manualPick) {
    const selected = tiers.find((t) => t.key === tierOf(opts.manualPick ?? ""));
    const current = selected ? alive(selected).find((s) => s.id === opts.manualPick)
      ?? (opts.manualPick.endsWith(":auto") ? alive(selected)[0] : null) ?? null : null;
    if (current) return { current, waiting: null };
    if (selected && (selected.state === "pending" || selected.state === "idle")) return { current: null, waiting: selected };
  }
  const firstOf = (t: WTier<S>) => {
    const ok = alive(t);
    const spanish = ok.filter((s) => s.subtitles?.some((sub) => /(^|[^a-z])(es|spa|spanish|español|espanol|castellano|latino)([^a-z]|$)/i.test(sub.label)));
    const pool = spanish.length ? spanish : ok.filter((s) => s.lang === "sub");
    return (t.key === "animex" ? pool.find((s) => s.id.startsWith(opts.preferred + ":")) : undefined) ?? pool[0] ?? ok[0] ?? null;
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
  if (!opts.manualPick && opts.pick && picked && picked.state !== "out" && !(picked.state === "pending" && opts.slow)) {
    const current = alive(picked).find((s) => s.id === opts.pick) ?? (picked.state === "ready" ? firstOf(picked) : null);
    return { current, waiting: !current && picked.state !== "ready" ? picked : waiting };
  }
  return { current: auto, waiting };
}
