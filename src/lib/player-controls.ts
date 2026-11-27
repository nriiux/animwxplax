export const CONTROLS_HIDE_DELAY_MS = 2000;

export function shouldAutoHideControls(paused: boolean) {
  return !paused;
}
