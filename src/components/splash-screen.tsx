import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const SEEN_KEY = "anivell:splash-seen";
const FILAMENTS = Array.from({ length: 31 }, (_, i) => 31 - i);
const LIGHTS = Array.from({ length: 28 }, (_, i) => i + 1);

export function SplashScreen() {
  const [phase, setPhase] = useState<"show" | "hide" | "gone">("show");
  const close = useCallback(() => {
    try { sessionStorage.setItem(SEEN_KEY, "1"); } catch { /* storage blocked */ }
    setPhase((current) => current === "show" ? "hide" : current);
  }, []);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SEEN_KEY)) {
        setPhase("gone");
        return;
      }
    } catch { /* storage blocked */ }
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(close, reducedMotion ? 500 : 4000);
    return () => window.clearTimeout(timer);
  }, [close]);

  useEffect(() => {
    if (phase !== "hide") return;
    const timer = window.setTimeout(() => setPhase("gone"), 450);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === "gone") return null;
  return (
    <Button
      type="button"
      variant="player"
      className={`netflix-splash ${phase === "hide" ? "intro-out" : ""}`}
      aria-label="Saltar introducción"
      onClick={close}
    >
      <div className="netflix-intro" data-letter="N" aria-hidden="true">
        {[1, 2, 3, 4].map((helper) => (
          <div className={`helper-${helper}`} key={helper}>
            <div className="effect-brush">
              {FILAMENTS.map((n) => <span className={`fur-${n}`} key={n} />)}
            </div>
            {helper === 1 && (
              <div className="effect-lumieres">
                {LIGHTS.map((n) => <span className={`lamp-${n}`} key={n} />)}
              </div>
            )}
          </div>
        ))}
      </div>
    </Button>
  );
}
