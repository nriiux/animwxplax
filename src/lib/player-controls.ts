export const CONTROLS_HIDE_DELAY_MS = 3000;

export function controlsHideDelay(_landscape: boolean) {
  return CONTROLS_HIDE_DELAY_MS;
}

export function scrubTarget(start: number, deltaX: number, width: number, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0 || width <= 0) return start;
  return Math.max(0, Math.min(duration, start + deltaX / width * duration));
}

export function shouldAutoHideControls(paused: boolean) {
  return !paused;
}
