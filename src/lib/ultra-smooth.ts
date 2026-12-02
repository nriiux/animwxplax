// Ultra Smooth: device tier detection, refresh-rate measurement and a runtime FPS guard.
export type Tier = "high" | "mid" | "low";

export function measureHz(ms = 600): Promise<number> {
  return new Promise((res) => {
    let frames = 0;
    const start = performance.now();
    const step = (t: number) => {
      frames++;
      if (t - start < ms) requestAnimationFrame(step);
      else res(Math.round((frames * 1000) / (t - start)));
    };
    requestAnimationFrame(step);
  });
}

export async function detectDevice(): Promise<{ tier: Tier; hz: number }> {
  const hz = await measureHz();
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const cores = nav.hardwareConcurrency || 4;
  const mem = nav.deviceMemory ?? 4; // Safari hides this; assume mid
  const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
  let score = 0;
  if (cores >= 6) score += 2; else if (cores >= 4) score += 1;
  if (mem >= 6) score += 2; else if (mem >= 4) score += 1;
  if (hz >= 90) score += 2; else if (hz >= 55) score += 1;
  if (isApple) score += 1;
  if (nav.connection?.saveData) score -= 1;
  if (hz < 45) score -= 2; // already struggling at idle
  const tier: Tier = score >= 5 ? "high" : score >= 3 ? "mid" : "low";
  return { tier, hz };
}

/** Watches real FPS; if it drops hard for a while, switch to a lighter animation set. */
export function startGuard(onLite: (lite: boolean) => void): () => void {
  let raf = 0, last = performance.now(), frames = 0, bad = 0, good = 0, lite = false;
  const loop = (t: number) => {
    frames++;
    if (t - last >= 1000) {
      const fps = (frames * 1000) / (t - last);
      frames = 0; last = t;
      if (document.visibilityState === "visible") {
        if (fps < 40) { bad++; good = 0; } else { good++; bad = 0; }
        if (!lite && bad >= 3) { lite = true; onLite(true); }
        if (lite && good >= 8) { lite = false; onLite(false); }
      }
    }
    raf = requestAnimationFrame(loop);
  };
  const visibility = () => {
    cancelAnimationFrame(raf);
    last = performance.now(); frames = 0; bad = 0; good = 0;
    if (!document.hidden) raf = requestAnimationFrame(loop);
  };
  document.addEventListener("visibilitychange", visibility);
  visibility();
  return () => { cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", visibility); };
}
