// Silence allowed before a source that shows no sign of loading is replaced; any progress restarts it.
export const STARTUP_TIMEOUT_MS = 10_000;
// Hard ceiling for a source that keeps trickling data without ever becoming playable.
export const STARTUP_MAX_MS = 25_000;
export const BUFFER_TIMEOUT_MS = 8_000;

// One failure per attachment; stale media events cannot fail the replacement.
export function playbackFailure(report: (at: number) => void, position: () => number, startAt: number) {
  let active = true;
  return {
    fail: () => {
      if (!active) return;
      active = false;
      const at = position();
      report(Number.isFinite(at) && at > 0 ? at : startAt);
    },
    cancel: () => { active = false; },
  };
}

/** Safari and Chrome refuse sound without a tap: that is a paused player, not a broken server. */
export const isAutoplayBlocked = (error: unknown): boolean => (error as { name?: string } | null)?.name === "NotAllowedError";

/** Startup watchdog: fails only after real silence, and never while the viewer still has to tap Play. */
export function startupWatch(fail: () => void, quiet = STARTUP_TIMEOUT_MS, max = STARTUP_MAX_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined, cap: ReturnType<typeof setTimeout> | undefined;
  let finished = false, held = false;
  const stop = () => { clearTimeout(timer); clearTimeout(cap); timer = cap = undefined; };
  const arm = () => { clearTimeout(timer); timer = setTimeout(fail, quiet); cap ??= setTimeout(fail, max); };
  arm();
  return {
    progress: () => { if (!finished && !held) arm(); },
    hold: () => { if (!finished) { held = true; stop(); } },
    release: () => { if (!finished && held) { held = false; arm(); } },
    done: () => { finished = true; stop(); },
  };
}
