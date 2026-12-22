import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstallGate } from "@/components/install-gate";

describe("acceso discreto de instalación", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1");
  });
  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("Safari · iOS cierra la pantalla y restaura el desplazamiento", () => {
    render(<InstallGate />);
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.click(screen.getByRole("button", { name: /^Safari · iOS$/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).not.toBe("hidden");
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("mantiene el acceso al volver durante la misma sesión", () => {
    const view = render(<InstallGate />);
    fireEvent.click(screen.getByRole("button", { name: /^Safari · iOS$/ }));
    view.unmount();
    render(<InstallGate />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Entendido sigue mostrando las instrucciones", () => {
    render(<InstallGate />);
    fireEvent.click(screen.getByRole("button", { name: /^Entendido$/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("Chrome · iOS no ofrece el acceso de Safari", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 CriOS/130.0 Mobile/15E148 Safari/604.1");
    render(<InstallGate />);
    expect(screen.getByText("Chrome · iOS", { exact: true })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Chrome · iOS$/ })).toBeNull();
  });
});