import { useEffect, useRef, useState } from "react";
import { isStandalone } from "@/lib/push";

type Env = { browser: string; os: "iOS" | "Android"; steps: { t: string; d: string; i: "share" | "plus" | "check" | "menu" }[] };
const SESSION_ACCESS = "anivell:install-session-access";

function detect(): Env | null {
  if (isStandalone() || window.self !== window.top) return null;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  if (!ios && !android) return null;
  if (ios) {
    const browser = /CriOS/.test(ua) ? "Chrome" : /FxiOS/.test(ua) ? "Firefox" : /EdgiOS/.test(ua) ? "Edge" : "Safari";
    const where = browser === "Safari" ? "en la barra inferior" : "junto a la barra de direcciones (arriba a la derecha)";
    return { browser, os: "iOS", steps: [
      { t: "Toca Compartir", d: `En ${browser}, toca el ícono de compartir ${where}.`, i: "share" },
      { t: "Agregar a inicio", d: "Desliza hacia abajo en el menú y elige «Agregar a pantalla de inicio».", i: "plus" },
      { t: "Confirma", d: "Toca «Agregar» en la esquina superior derecha.", i: "check" },
    ] };
  }
  const browser = /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox/.test(ua) ? "Firefox" : "Chrome";
  return { browser, os: "Android", steps: [
    { t: "Abre el menú", d: `En ${browser}, toca los tres puntos (arriba a la derecha).`, i: "menu" },
    { t: "Agregar a inicio", d: "Elige «Instalar app» o «Agregar a pantalla de inicio».", i: "plus" },
    { t: "Confirma", d: "Toca «Instalar» o «Agregar» para terminar.", i: "check" },
  ] };
}

const Ico = ({ k }: { k: Env["steps"][number]["i"] }) => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {k === "share" && <><path d="M12 3v12" /><path d="m8 7 4-4 4 4" /><path d="M6 11v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8" /></>}
    {k === "plus" && <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" /></>}
    {k === "check" && <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>}
    {k === "menu" && <><circle cx="12" cy="5" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="12" cy="19" r="1.2" /></>}
  </svg>
);

export function InstallGate() {
  const [env, setEnv] = useState<Env | null>(null);
  const dismissed = useRef(false);
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    try { dismissed.current = sessionStorage.getItem(SESSION_ACCESS) === "1"; } catch { /* Storage can be unavailable in private browsers. */ }
    const check = () => setEnv(dismissed.current ? null : detect());
    check();
    const mq = window.matchMedia("(display-mode: standalone)");
    mq.addEventListener?.("change", check);
    document.addEventListener("visibilitychange", check);
    return () => { mq.removeEventListener?.("change", check); document.removeEventListener("visibilitychange", check); };
  }, []);
  useEffect(() => {
    if (!env) return;
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = o; };
  }, [env]);
  const enter = () => {
    dismissed.current = true;
    try { sessionStorage.setItem(SESSION_ACCESS, "1"); } catch { /* In-memory dismissal still works. */ }
    setEnv(null);
  };
  if (!env) return null;
  return (
    <div className="ig-root" role="dialog" aria-modal="true" aria-labelledby="ig-title">
      <style>{CSS}</style>
      <div className="ig-scroll">
        {env.browser === "Safari" && env.os === "iOS" ? (
          <button type="button" className="ig-chip" onClick={enter}>{env.browser} · {env.os}</button>
        ) : <div className="ig-chip">{env.browser} · {env.os}</div>}
        <div className="ig-icon">
          <img src="/app-icon-512.png" alt="" />
          <span className="ig-bell"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15Z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg></span>
        </div>
        <h1 id="ig-title">Agrega AniVell a tu inicio</h1>
        <p className="ig-lead">Para usar AniVell necesitas instalarla en tu pantalla de inicio. Así funciona más fluida y con notificaciones.</p>
        <ol key={pulse} className="ig-steps">
          {env.steps.map((s, n) => (
            <li key={s.t} style={{ animationDelay: `${n * 90}ms` }}>
              <span className="ig-n">{n + 1}</span>
              <span className="ig-tile"><Ico k={s.i} /></span>
              <span><strong>{s.t}</strong><small>{s.d}</small></span>
            </li>
          ))}
        </ol>
      </div>
      <button type="button" className="ig-btn" onClick={() => setPulse((p) => p + 1)}>Entendido</button>
    </div>
  );
}

const CSS = `
.ig-root{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;background:var(--color-background);color:var(--color-foreground);padding:max(1rem,env(safe-area-inset-top)) 1.25rem max(1rem,env(safe-area-inset-bottom));animation:ig-in .45s cubic-bezier(.2,.9,.3,1) both}
.ig-scroll{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;align-items:center;text-align:center;max-width:30rem;margin:0 auto;width:100%}
.ig-chip{align-self:flex-start;padding:.45rem .9rem;border:0;border-radius:999px;background:color-mix(in oklab,var(--color-foreground) 10%,transparent);font-family:inherit;font-size:.82rem;font-weight:600;color:var(--color-muted-foreground)}
button.ig-chip{min-height:44px;cursor:pointer}
button.ig-chip:focus-visible{outline:2px solid var(--color-primary);outline-offset:3px}
.ig-icon{position:relative;margin:2.2rem 0 1.4rem;width:86px;height:86px;border-radius:22px;box-shadow:0 0 70px -10px color-mix(in oklab,var(--color-primary) 55%,transparent)}
.ig-icon img{width:100%;height:100%;border-radius:22px;object-fit:cover}
.ig-bell{position:absolute;right:-12px;bottom:-12px;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--color-primary);color:var(--color-primary-foreground);border:3px solid var(--color-background)}
.ig-root h1{margin:0;font-size:1.6rem;font-weight:800;letter-spacing:-.02em}
.ig-lead{margin:.7rem 0 1.6rem;color:var(--color-muted-foreground);font-size:.95rem;line-height:1.5}
.ig-steps{list-style:none;margin:0;padding:0;width:100%;text-align:left}
.ig-steps li{display:grid;grid-template-columns:1.2rem 3.2rem 1fr;gap:.9rem;align-items:center;padding:1rem 0;border-bottom:1px solid color-mix(in oklab,var(--color-foreground) 12%,transparent);animation:ig-up .5s cubic-bezier(.2,.9,.3,1) both}
.ig-steps li:last-child{border-bottom:0}
.ig-n{font-weight:700;color:var(--color-muted-foreground)}
.ig-tile{display:grid;place-items:center;width:3.2rem;height:3.2rem;border-radius:14px;background:color-mix(in oklab,var(--color-foreground) 9%,transparent)}
.ig-steps strong{display:block;font-size:1.02rem;margin-bottom:.2rem}
.ig-steps small{display:block;font-size:.85rem;line-height:1.4;color:var(--color-muted-foreground)}
.ig-btn{flex:none;width:100%;max-width:30rem;margin:1rem auto 0;padding:1rem;border:0;border-radius:18px;background:var(--color-primary);color:var(--color-primary-foreground);font-size:1.02rem;font-weight:700;cursor:pointer;transition:transform .15s}
.ig-btn:active{transform:scale(.97)}
@keyframes ig-in{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
@keyframes ig-up{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.ig-root,.ig-steps li{animation:none}}
`;
