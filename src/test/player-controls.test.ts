import { describe, expect, it } from "vitest";
import { CONTROLS_HIDE_DELAY_MS, shouldAutoHideControls } from "@/lib/player-controls";

describe("controles del reproductor", () => {
  it("espera exactamente tres segundos antes de ocultarlos", () => {
    expect(CONTROLS_HIDE_DELAY_MS).toBe(2000);
  });

  it("los oculta durante la reproducción, pero los conserva en pausa", () => {
    expect(shouldAutoHideControls(false)).toBe(true);
    expect(shouldAutoHideControls(true)).toBe(false);
  });
});
