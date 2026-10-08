import { useState } from "react";
import { ArrowRight, Bell, House, Instagram, LayoutGrid } from "lucide-react";
import girl from "@/assets/splash-girl.png";

const IG = "https://www.instagram.com/nryukx?stkn=MTBxcml3dHR6OXJsaA%3D%3D&utm_source=qr";

export function SplashScreen() {
  const [phase, setPhase] = useState<"show" | "hide" | "gone">("show");
  const close = () => {
    setPhase("hide");
    setTimeout(() => setPhase("gone"), 1200);
  };
  if (phase === "gone") return null;
  return (
    <div className={`splash ${phase === "hide" ? "splash-out" : ""}`}>
      <div className="splash-glow" />
      <img src={girl} alt="" className="splash-girl" />
      <div className="splash-fade" />
      <a href={IG} target="_blank" rel="noreferrer" aria-label="Instagram" className="splash-ig">
        <Instagram strokeWidth={2.2} />
      </a>
      <div className="splash-brand">
        <span className="splash-kicker">Welcome to</span>
        <h1 className="splash-title">
          Ani<span>Vell</span>
        </h1>
        <p className="splash-tag">
          Your anime world, beautifully simple. Discover your favorite stories, explore new adventures, and enjoy every moment in a clean, elegant experience designed for anime lovers.
        </p>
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
