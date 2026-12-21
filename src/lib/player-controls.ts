export const CONTROLS_HIDE_DELAY_MS = 3000;

/** Only one decode/seek at a time; replace queued positions instead of replaying a drag's backlog. */
export function createScrubPreviewSync(getMedia: () => Pick<HTMLVideoElement, "currentTime" | "duration" | "readyState" | "seeking"> | null, onFrame: (time: number) => void) {
  let wanted: number | null = null;
  let inFlight = false;
  const flush = () => {
    const media = getMedia();
    if (!media || wanted === null || inFlight || media.seeking || media.readyState < 2) return;
    const target = Math.max(0, Math.min(wanted, Number.isFinite(media.duration) ? Math.max(0, media.duration - 0.05) : wanted));
    wanted = null;
    if (Math.abs(media.currentTime - target) < 0.04) { onFrame(media.currentTime); return; }
    inFlight = true;
    media.currentTime = target;
  };
  return {
    request: (time: number) => { if (Number.isFinite(time)) wanted = time; },
    flush,
    settled: () => {
      const media = getMedia();
      if (!media || media.seeking || media.readyState < 2) return;
      inFlight = false;
      onFrame(media.currentTime);
      flush();
    },
    reset: () => { wanted = null; inFlight = false; },
  };
}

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

/** One native write for iOS; other browsers use three bounded steps, without seeking. */
export function transitionPlaybackSpeed(media: PitchMedia, target: number, singleStep = false) {
  if (singleStep) { setPlaybackSpeed(media, target); return () => {}; }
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
