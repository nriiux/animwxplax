import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { ArrowRight, Bell, House, Instagram, LayoutGrid, X } from "@/components/app-icons";
import girl from "@/assets/splash-girl.png";

const IG = "https://www.instagram.com/nryukx?stkn=MTBxcml3dHR6OXJsaA%3D%3D&utm_source=qr";
const SplashMascot = lazy(() => import("@/components/splash-mascot"));
const SEEN_KEY = "anivell:splash-seen";

export function SplashScreen() {
  const [phase, setPhase] = useState<"show" | "hide" | "gone">("show");
  const [terms, setTerms] = useState(false);
  const [glow, setGlow] = useState(false);
  const onPoint = useCallback((on: boolean) => setGlow(on), []);
  // Show the welcome screen only once per browser session, so reloads don't block the app.
  useEffect(() => {
    try { if (sessionStorage.getItem(SEEN_KEY)) setPhase("gone"); } catch { /* storage blocked */ }
  }, []);
  const close = () => {
    try { sessionStorage.setItem(SEEN_KEY, "1"); } catch { /* storage blocked */ }
    setPhase("hide");
    setTimeout(() => setPhase("gone"), 550);
  };
  if (phase === "gone") return null;
  return (
    <div className={`splash ${phase === "hide" ? "splash-out" : ""}`}>
      <div className="splash-glow" />
      <img src={girl} alt="" className="splash-girl" />
      <div className="splash-fade" />
      <ClientOnly fallback={null}><Suspense fallback={null}><SplashMascot onPoint={onPoint} /></Suspense></ClientOnly>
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
        <button className={`splash-enter ${glow ? "splash-enter-glow" : ""}`} onClick={close}>
          <span>Enter</span><ArrowRight strokeWidth={2.4} />
        </button>
        <p className="splash-legal">By entering you agree to the <button type="button" onClick={() => setTerms(true)}>Terms &amp; Conditions</button></p>
      </div>
      {terms && (
        <div className="splash-terms" role="dialog" aria-modal="true" aria-label="Terms and Conditions">
          <button className="splash-terms-x" aria-label="Close" onClick={() => setTerms(false)}><X /></button>
          <h2>Terms &amp; Conditions</h2>
          <ol>
            <li><b>Use of the app.</b> AniVell is a free, personal project for discovering and watching anime. Use it only for lawful, personal and non-commercial purposes.</li>
            <li><b>Content.</b> AniVell does not host video files. Titles, covers and information come from public sources and belong to their respective owners.</li>
            <li><b>Your data.</b> Favorites, progress and preferences are stored only on your device. No account is required.</li>
            <li><b>Notifications.</b> If you turn them on, you will only receive alerts about new anime, chapters and updates. You can turn them off anytime.</li>
            <li><b>Availability.</b> The service is provided "as is". Some videos may stop working if their source changes.</li>
            <li><b>Changes.</b> These terms may be updated. Continuing to use AniVell means you accept the current version.</li>
          </ol>
          <button className="splash-enter" onClick={() => setTerms(false)}><span>Got it</span><ArrowRight strokeWidth={2.4} /></button>
        </div>
      )}
    </div>
  );
}
