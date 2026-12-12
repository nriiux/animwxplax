import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VideoPlayer } from "@/components/video-player";

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("selección de servidor en ajustes", () => {
  it.each(["manual", "auto"])("conserva el menú abierto al elegir %s", (mode) => {
    vi.useFakeTimers();
    const onPickServer = vi.fn();
    render(<VideoPlayer source={null} servers={[]} onPickServer={onPickServer}
      onFail={() => {}} onProgress={() => {}} onNearEnd={() => {}} onEnded={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /^Ajustes$/ }));
    fireEvent.click(screen.getByRole("button", { name: /Servidor/ }));
    if (mode === "manual") {
      // A real provider can be pending while its selection remains visible.
      cleanup();
      render(<VideoPlayer source={null} servers={[{ id: "aniflow:sub", label: "AniFlow", lang: "sub", pending: true }]}
        onPickServer={onPickServer} onFail={() => {}} onProgress={() => {}} onNearEnd={() => {}} onEnded={() => {}} />);
      fireEvent.click(screen.getByRole("button", { name: /^Ajustes$/ }));
      fireEvent.click(screen.getByRole("button", { name: /Servidor/ }));
    }
    fireEvent.click(screen.getByRole("button", { name: mode === "manual" ? /AniFlow/ : /Automático/ }));
    act(() => vi.advanceTimersByTime(350));
    expect(onPickServer).toHaveBeenCalledWith(mode === "manual" ? "aniflow:sub" : "auto");
    expect(screen.getByRole("dialog", { name: "Ajustes del reproductor" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Servidor" })).toBeInTheDocument();
  });
});

describe("selección de capítulos en el reproductor", () => {
  it("cambia al capítulo seleccionado mediante el callback existente", () => {
    vi.useFakeTimers();
    const onEpisode = vi.fn();
    render(<VideoPlayer source={null} servers={[]} episode={1}
      episodes={[{ number: 1 }, { number: 2 }]}
      onEpisode={onEpisode} onPickServer={() => {}} onFail={() => {}}
      onProgress={() => {}} onNearEnd={() => {}} onEnded={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /^Episodios$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Capítulo 2" }));
    expect(onEpisode).toHaveBeenCalledExactlyOnceWith(2);
    act(() => vi.advanceTimersByTime(350));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("no reinicia el capítulo actual al seleccionarlo otra vez", () => {
    const onEpisode = vi.fn();
    render(<VideoPlayer source={null} servers={[]} episode={1}
      episodes={[{ number: 1 }, { number: 2 }]}
      onEpisode={onEpisode} onPickServer={() => {}} onFail={() => {}}
      onProgress={() => {}} onNearEnd={() => {}} onEnded={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /^Episodios$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Capítulo 1" }));
    expect(onEpisode).not.toHaveBeenCalled();
  });
});