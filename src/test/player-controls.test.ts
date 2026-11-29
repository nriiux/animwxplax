import { describe, expect, it } from "vitest";
import { CONTROLS_HIDE_DELAY_MS, controlsHideDelay, scrubTarget, shouldAutoHideControls } from "@/lib/player-controls";

describe("controles del reproductor", () => {
  it("conserva los controles 3 segundos en vertical", () => {
    expect(CONTROLS_HIDE_DELAY_MS).toBe(3000);
    expect(controlsHideDelay(false)).toBe(3000);
  });

  it("conserva los controles 3 segundos en horizontal", () => {
    expect(controlsHideDelay(true)).toBe(3000);
  });

  it("avanza hasta la posición elegida con el deslizamiento inferior", () => {
    expect(scrubTarget(120, 100, 1000, 1200)).toBe(240);
    expect(scrubTarget(120, -100, 1000, 1200)).toBe(0);
    expect(scrubTarget(1100, 200, 1000, 1200)).toBe(1200);
    expect(scrubTarget(120, 100, 1000, Infinity)).toBe(120);
  });

  it("los oculta durante la reproducción, pero los conserva en pausa", () => {
    expect(shouldAutoHideControls(false)).toBe(true);
    expect(shouldAutoHideControls(true)).toBe(false);
  });
});
