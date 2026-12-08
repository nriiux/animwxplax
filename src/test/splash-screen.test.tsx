import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SplashScreen } from "@/components/splash-screen";

describe("introducción obligatoria", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it("no permite que los toques salten la animación", () => {
    render(<SplashScreen />);
    const intro = screen.getByRole("status");
    fireEvent.pointerDown(intro, { pointerType: "touch" });
    fireEvent.pointerUp(intro, { pointerType: "touch" });
    fireEvent.click(intro);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(sessionStorage.getItem("anivell:splash-seen")).toBeNull();
  });

  it("termina automáticamente después de la animación completa", () => {
    render(<SplashScreen />);
    act(() => vi.advanceTimersByTime(3999));
    expect(sessionStorage.getItem("anivell:splash-seen")).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(sessionStorage.getItem("anivell:splash-seen")).toBe("1");
    act(() => vi.advanceTimersByTime(450));
    expect(screen.queryByRole("status")).toBeNull();
  });
});