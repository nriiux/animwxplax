import { describe, expect, it, vi } from "vitest";
import { playbackFailure, startupWatch, isAutoplayBlocked, STARTUP_TIMEOUT_MS, STARTUP_MAX_MS, BUFFER_TIMEOUT_MS } from "@/lib/playback-recovery";

describe("silent playback recovery", () => {
  it("gives a silent source ten seconds before replacing it", () => {
    vi.useFakeTimers();
    const fail = vi.fn();
    startupWatch(fail);
    vi.advanceTimersByTime(STARTUP_TIMEOUT_MS - 1); expect(fail).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(fail).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
  it("keeps a slow source that is still loading, up to the hard ceiling", () => {
    vi.useFakeTimers();
    const fail = vi.fn();
    const watch = startupWatch(fail);
    for (let t = 0; t < STARTUP_MAX_MS - 4_000; t += 4_000) { vi.advanceTimersByTime(4_000); watch.progress(); }
    expect(fail).not.toHaveBeenCalled();
    vi.advanceTimersByTime(4_000); expect(fail).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
  it("never fails a source that became playable", () => {
    vi.useFakeTimers();
    const fail = vi.fn();
    startupWatch(fail).done();
    vi.advanceTimersByTime(STARTUP_MAX_MS * 2); expect(fail).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
  it("waits for the viewer's tap when autoplay is refused, then resumes watching", () => {
    vi.useFakeTimers();
    const fail = vi.fn();
    const watch = startupWatch(fail);
    expect(isAutoplayBlocked({ name: "NotAllowedError" })).toBe(true);
    expect(isAutoplayBlocked({ name: "NotSupportedError" })).toBe(false);
    watch.hold();
    vi.advanceTimersByTime(STARTUP_MAX_MS * 4); expect(fail).not.toHaveBeenCalled();
    watch.release();
    vi.advanceTimersByTime(STARTUP_TIMEOUT_MS); expect(fail).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
  it("bounds each buffering recovery attempt", () => {
    expect(BUFFER_TIMEOUT_MS).toBe(8_000);
  });
  it("reports the exact current second only once despite competing errors", () => {
    const report = vi.fn();
    const failure = playbackFailure(report, () => 127.5, 90);
    failure.fail(); failure.fail();
    expect(report).toHaveBeenCalledExactlyOnceWith(127.5);
  });
  it("retains the supplied offset if a replacement fails before metadata", () => {
    const report = vi.fn();
    playbackFailure(report, () => 0, 127.5).fail();
    expect(report).toHaveBeenCalledExactlyOnceWith(127.5);
  });
  it("ignores stale failures after a source is detached", () => {
    const report = vi.fn();
    const failure = playbackFailure(report, () => 12, 0);
    failure.cancel(); failure.fail();
    expect(report).not.toHaveBeenCalled();
  });
});