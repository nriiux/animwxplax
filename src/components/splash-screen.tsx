import { useEffect, useState } from "react";
import { ArrowRight, Bell, House, LayoutGrid } from "lucide-react";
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
          <div><House strokeWidth={2.4} /><small>Home</small></div>
          <div><LayoutGrid strokeWidth={2.4} /><small>Series</small></div>
          <div><Bell strokeWidth={2.4} /><small>Alerts</small></div>
        </div>
        <button className="splash-enter" onClick={close}>
          <span>Enter</span><ArrowRight strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}
