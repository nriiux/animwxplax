import { describe, expect, it } from "vitest";
import { CONTROLS_HIDE_DELAY_MS, controlsHideDelay, fullscreenAction, scrubTarget, setPlaybackSpeed, shouldAutoHideControls } from "@/lib/player-controls";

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

  it("mantiene el tono natural al activar x2 y volver a la velocidad anterior", () => {
    const media = { playbackRate: 1.25, preservesPitch: false, webkitPreservesPitch: false, mozPreservesPitch: false };
    setPlaybackSpeed(media, 2);
    expect(media).toEqual({ playbackRate: 2, preservesPitch: true, webkitPreservesPitch: true, mozPreservesPitch: true });
    setPlaybackSpeed(media, 1.25);
    expect(media.playbackRate).toBe(1.25);
    expect(media.preservesPitch).toBe(true);
  });

  it("no reasigna la velocidad ni el tono si ya están configurados", () => {
    let rateWrites = 0, pitchWrites = 0;
    const media = {
      get playbackRate() { return 2; },
      set playbackRate(_value: number) { rateWrites++; },
      get preservesPitch() { return true; },
      set preservesPitch(_value: boolean) { pitchWrites++; },
    };
    setPlaybackSpeed(media, 2);
    expect(rateWrites).toBe(0);
    expect(pitchWrites).toBe(0);
  });

  it("muestra el aviso en móvil vertical sin entrar en pantalla completa", () => {
    expect(fullscreenAction(false, true, false)).toBe("prompt");
  });

  it("permite entrar en horizontal y en escritorio, y salir en cualquier orientación", () => {
    expect(fullscreenAction(false, true, true)).toBe("enter");
    expect(fullscreenAction(false, false, false)).toBe("enter");
    expect(fullscreenAction(true, true, true)).toBe("exit");
    expect(fullscreenAction(true, true, false)).toBe("exit");
  });
});
