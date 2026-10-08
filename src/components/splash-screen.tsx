import { useEffect, useState } from "react";
import { ChevronRight, Clapperboard, Languages, MonitorPlay } from "lucide-react";
import girl from "@/assets/splash-girl.png";

export function SplashScreen() {
  const [phase, setPhase] = useState<"show" | "hide" | "gone">("show");
  const close = () => {
    setPhase("hide");
    setTimeout(() => setPhase("gone"), 1200);
  };
  useEffect(() => {
    const a = setTimeout(close, 6500);
    return () => clearTimeout(a);
  }, []);
  if (phase === "gone") return null;
  return (
    <div className={`splash ${phase === "hide" ? "splash-out" : ""}`}>
      <div className="splash-glow" />
      <img src={girl} alt="" className="splash-girl" />
      <div className="splash-fade" />
      <div className="splash-brand">
        <span className="splash-kicker">Welcome to</span>
        <h1 className="splash-title">
          Ani<span>Vell</span>
        </h1>
        <p className="splash-tag">Your anime world, beautifully simple.</p>
        <div className="splash-feats">
          <div><MonitorPlay strokeWidth={1.5} /><small>Stream</small></div>
          <div><Clapperboard strokeWidth={1.5} /><small>Series</small></div>
          <div><Languages strokeWidth={1.5} /><small>15 languages</small></div>
        </div>
        <button className="splash-enter" onClick={close}>
          Enter <ChevronRight strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
