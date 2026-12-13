export const STARTUP_TIMEOUT_MS = 3_000;
export const BUFFER_TIMEOUT_MS = 8_000;
export const PROVIDER_RESCUE_TIMEOUT_MS = 20_000;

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