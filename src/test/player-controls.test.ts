import { describe, expect, it, vi } from "vitest";
import { createScrubPreviewSync, CONTROLS_HIDE_DELAY_MS, controlsHideDelay, fullscreenAction, scrubTarget, setPlaybackSpeed, transitionPlaybackSpeed, shouldAutoHideControls } from "@/lib/player-controls";

describe("controles del reproductor", () => {
  it("sincroniza el fotograma y descarta posiciones intermedias al deslizar rápido", () => {
    const frames: number[] = [];
    const media = { currentTime: 0, duration: 100, readyState: 2, seeking: false };
    const sync = createScrubPreviewSync(() => media, at => frames.push(at));
    sync.request(10); sync.flush();
    expect(media.currentTime).toBe(10);
    sync.request(20); sync.flush(); sync.request(30); sync.flush();
    expect(media.currentTime).toBe(10);
    sync.settled();
    expect(frames).toEqual([10]);
    expect(media.currentTime).toBe(30);
    sync.settled();
    expect(frames).toEqual([10, 30]);
  });

  it("espera datos y cancela los saltos pendientes al soltar", () => {
    const media = { currentTime: 0, duration: 100, readyState: 1, seeking: false };
    const sync = createScrubPreviewSync(() => media, vi.fn());
    sync.request(50); sync.flush(); expect(media.currentTime).toBe(0);
    media.readyState = 2; sync.flush(); expect(media.currentTime).toBe(50);
    sync.request(80); sync.reset(); sync.settled(); expect(media.currentTime).toBe(50);
  });
  it("aplica y restaura la velocidad en iOS con una sola escritura sin temporizadores", () => {
    vi.useFakeTimers();
    try {
      let rate = 1; const writes: number[] = [];
      const media = { get playbackRate() { return rate; }, set playbackRate(value: number) { writes.push(value); rate = value; }, preservesPitch: true, currentTime: 42, pause: vi.fn(), load: vi.fn() };
      transitionPlaybackSpeed(media, 2, true)();
      expect(writes).toEqual([2]);
      expect(vi.getTimerCount()).toBe(0);
      transitionPlaybackSpeed(media, 1, true)();
      expect(writes).toEqual([2, 1]);
      expect(media.currentTime).toBe(42);
      expect(media.pause).not.toHaveBeenCalled();
      expect(media.load).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it("suaviza x2 y restaura la velocidad sin pausa, salto o recarga", () => {
    vi.useFakeTimers();
    try {
      const media = { playbackRate: 1.25, preservesPitch: true, currentTime: 42, pause: vi.fn(), load: vi.fn() };
      transitionPlaybackSpeed(media, 2);
      vi.advanceTimersByTime(60);
      expect(media.playbackRate).toBe(1.5);
      vi.advanceTimersByTime(120);
      expect(media.playbackRate).toBe(2);
      transitionPlaybackSpeed(media, 1.25);
      vi.advanceTimersByTime(180);
      expect(media.playbackRate).toBe(1.25);
      expect(media.currentTime).toBe(42);
      expect(media.pause).not.toHaveBeenCalled();
      expect(media.load).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it("cancela una transición x2 al soltar antes de terminar", () => {
    vi.useFakeTimers();
    try {
      const media = { playbackRate: 1, preservesPitch: true };
      const cancel = transitionPlaybackSpeed(media, 2);
      vi.advanceTimersByTime(60);
      cancel();
      transitionPlaybackSpeed(media, 1);
      vi.advanceTimersByTime(180);
      expect(media.playbackRate).toBe(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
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
