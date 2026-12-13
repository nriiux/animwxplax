import { describe, expect, it, vi } from "vitest";
import { playbackFailure, STARTUP_TIMEOUT_MS, BUFFER_TIMEOUT_MS, PROVIDER_RESCUE_TIMEOUT_MS } from "@/lib/playback-recovery";

describe("silent playback recovery", () => {
  it("bounds a non-starting source to three seconds", () => {
    expect(STARTUP_TIMEOUT_MS).toBe(3_000);
  });
  it("bounds each buffering recovery attempt", () => {
    expect(BUFFER_TIMEOUT_MS).toBe(8_000);
  });
  it("bounds pending-provider waiting before embed rescue", () => {
    expect(PROVIDER_RESCUE_TIMEOUT_MS).toBe(20_000);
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