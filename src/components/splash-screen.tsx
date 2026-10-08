import { useEffect, useState } from "react";
import { Play, Sparkles, Tv } from "lucide-react";
import girl from "@/assets/splash-girl.png";

export function SplashScreen() {
  const [phase, setPhase] = useState<"show" | "hide" | "gone">("show");
  useEffect(() => {
    const a = setTimeout(() => setPhase("hide"), 2600);
    const b = setTimeout(() => setPhase("gone"), 3400);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  if (phase === "gone") return null;
  return (
    <div className={`splash ${phase === "hide" ? "splash-out" : ""}`} aria-hidden="true">
      <div className="splash-glow" />
      <img src={girl} alt="" className="splash-girl" />
      <div className="splash-brand">
        <h1 className="splash-title">AniVell</h1>
        <div className="splash-icons">
          <Tv strokeWidth={1.75} />
          <Play strokeWidth={1.75} />
          <Sparkles strokeWidth={1.75} />
        </div>
        <div className="splash-bar"><span /></div>
      </div>
    </div>
  );
}
