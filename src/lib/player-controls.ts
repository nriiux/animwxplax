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

type PitchMedia = Pick<HTMLMediaElement, "playbackRate" | "preservesPitch"> & {
  webkitPreservesPitch?: boolean;
  mozPreservesPitch?: boolean;
};

/** Native time stretching; never reload, pause or seek when changing speed. */
export function setPlaybackSpeed(media: PitchMedia, speed: number) {
  if (!media.preservesPitch) media.preservesPitch = true;
  if ("webkitPreservesPitch" in media && !media.webkitPreservesPitch) media.webkitPreservesPitch = true;
  if ("mozPreservesPitch" in media && !media.mozPreservesPitch) media.mozPreservesPitch = true;
  if (media.playbackRate !== speed) media.playbackRate = speed;
}

/** Three bounded steps soften temporary speed changes without touching the media timeline. */
export function transitionPlaybackSpeed(media: PitchMedia, target: number) {
  const from = media.playbackRate;
  if (from === target) return () => {};
  let step = 0;
  const timer = setInterval(() => {
    step++;
    setPlaybackSpeed(media, from + (target - from) * step / 3);
    if (step === 3) clearInterval(timer);
  }, 60);
  return () => clearInterval(timer);
}

export function fullscreenAction(immersive: boolean, mobile: boolean, landscape: boolean) {
  if (immersive) return "exit";
  return mobile && !landscape ? "prompt" : "enter";
}
