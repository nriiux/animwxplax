import { useCallback, useEffect, useRef, useState, type ReactNode, type CSSProperties, type SVGProps, type MouseEvent as RME, type PointerEvent as RPE } from "react";
import { setPref, usePrefs } from "@/lib/prefs";
import { controlsHideDelay, scrubTarget, shouldAutoHideControls } from "@/lib/player-controls";
import { SUB_FONTS, type ZenServer, type ZenSource } from "@/components/zen-player";

const PLAYER_CSS = `
.vp-root{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.vp-root .vp-stage{background:#000}
.vp-root .vp-video{object-position:center}
.vp-root .vp-controls-top{padding:.5rem .75rem 0;gap:.25rem}
.vp-root .vp-fullscreen .vp-controls-top{padding-top:calc(env(safe-area-inset-top,0px) + .5rem);padding-right:max(.75rem,env(safe-area-inset-right,0px));padding-left:max(.75rem,env(safe-area-inset-left,0px))}
.vp-root .vp-controls-bottom{padding-right:max(.75rem,env(safe-area-inset-right,0px));padding-bottom:max(.5rem,env(safe-area-inset-bottom,0px));padding-left:max(.75rem,env(safe-area-inset-left,0px))}
.vp-root .vp-panel{padding-bottom:max(1.5rem,env(safe-area-inset-bottom,0px))}
.vp-root .press{transition:transform .18s cubic-bezier(.3,.7,.4,1),background-color .2s,opacity .2s,box-shadow .25s}.vp-root .press:active{transform:scale(.9)}
@keyframes vp-sheet-up{from{transform:translateY(100%)}to{transform:translateY(0)}}
@keyframes vp-sheet-down{from{transform:translateY(0)}to{transform:translateY(100%)}}
@keyframes vp-sheet-left{from{transform:translateX(100%);opacity:.4}to{transform:translateX(0);opacity:1}}
@keyframes vp-sheet-right{from{transform:translateX(0);opacity:1}to{transform:translateX(100%);opacity:0}}
@keyframes vp-fade{from{opacity:0}to{opacity:1}}
@keyframes vp-fade-out{from{opacity:1}to{opacity:0}}
@keyframes vp-pop{0%{transform:scale(.6);opacity:0}40%{opacity:.9}100%{transform:scale(1.25);opacity:0}}
@keyframes vp-center{0%{transform:scale(.82);opacity:0;filter:blur(4px)}22%{transform:scale(1);opacity:1;filter:blur(0)}70%{transform:scale(1.02);opacity:1}100%{transform:scale(1.14);opacity:0}}
@keyframes vp-ring{0%{transform:scale(.9);opacity:.55}100%{transform:scale(1.7);opacity:0}}
@keyframes vp-push-in{from{transform:translateX(26%);opacity:0}to{transform:translateX(0);opacity:1}}
@keyframes vp-push-back{from{transform:translateX(-26%);opacity:0}to{transform:translateX(0);opacity:1}}
@keyframes vp-rise{from{transform:translateY(12px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes vp-swap{0%{transform:scale(.6) rotate(-90deg);opacity:0;filter:blur(3px)}60%{transform:scale(1.06) rotate(4deg);opacity:1;filter:blur(0)}100%{transform:scale(1) rotate(0)}}
@keyframes vp-check{0%{transform:scale(0) rotate(-25deg);opacity:0}70%{transform:scale(1.3);opacity:1}100%{transform:scale(1)}}
@keyframes vp-spin{to{transform:rotate(360deg)}}
@keyframes vp-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-3px)}45%{transform:translateX(3px)}70%{transform:translateX(-2px)}}
@keyframes vp-glow{0%{box-shadow:0 0 0 0 rgba(255,255,255,.35)}100%{box-shadow:0 0 0 14px rgba(255,255,255,0)}}
@keyframes vp-loader{to{transform:rotate(360deg)}}
.vp-root .anim-sheet{animation:vp-sheet-up .4s cubic-bezier(.2,.9,.3,1)}
.vp-root .anim-sheet-out{animation:vp-sheet-down .26s cubic-bezier(.5,0,.75,0) forwards}
.vp-root .anim-fade{animation:vp-fade .3s ease-out}
.vp-root .anim-fade-out{animation:vp-fade-out .24s ease-in forwards}
.vp-root .anim-pop{animation:vp-pop .6s ease-out forwards}
.vp-root .anim-center{animation:vp-center .62s cubic-bezier(.16,1,.3,1) forwards;position:relative;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 0 0 1px rgba(255,255,255,.14) inset}
.vp-root .anim-center::after{content:'';position:absolute;inset:0;border-radius:inherit;border:1.5px solid rgba(255,255,255,.5);animation:vp-ring .62s cubic-bezier(.16,1,.3,1) forwards}
.vp-root .anim-push{animation:vp-push-in .32s cubic-bezier(.2,.9,.3,1) backwards}
.vp-root .anim-push-back{animation:vp-push-back .32s cubic-bezier(.2,.9,.3,1) backwards}
.vp-root .anim-rise{animation:vp-rise .34s cubic-bezier(.2,.9,.3,1) backwards;animation-delay:calc(var(--i,0)*var(--d,45ms))}
.vp-root .anim-swap{animation:vp-swap .42s cubic-bezier(.16,1,.3,1)}
.vp-root .anim-check{animation:vp-check .36s cubic-bezier(.2,.9,.3,1) backwards}
.vp-root .anim-spin{animation:vp-spin .75s cubic-bezier(.4,0,.2,1)}
.vp-root .anim-shake{animation:vp-shake .4s ease-in-out}
.vp-root .anim-glow{animation:vp-glow .65s ease-out}
.vp-root .vp-loader{width:44px;height:44px;border-radius:99px;border:3px solid rgba(255,255,255,.2);border-top-color:#fff;animation:vp-loader .8s linear infinite}
@media(min-width:768px){
.vp-root .anim-sheet{animation:vp-sheet-left .4s cubic-bezier(.2,.9,.3,1)}
.vp-root .anim-sheet-out{animation:vp-sheet-right .26s cubic-bezier(.5,0,.75,0) forwards}
}
.vp-root .vp-video{transform:translateZ(0);backface-visibility:hidden;will-change:transform;contain:paint}
.vp-root .range{-webkit-appearance:none;appearance:none;background:transparent;height:20px;cursor:pointer}
.vp-root .range::-webkit-slider-runnable-track{height:4px;border-radius:99px;background:linear-gradient(to right,#fff var(--p,0%),rgba(255,255,255,.22) var(--p,0%))}
.vp-root .range::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;margin-top:-5px;border-radius:99px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4);transition:transform .15s}
.vp-root .range::-moz-range-track{height:4px;border-radius:99px;background:rgba(255,255,255,.22)}
.vp-root .range::-moz-range-progress{height:4px;border-radius:99px;background:#fff}
.vp-root .range::-moz-range-thumb{width:14px;height:14px;border:0;border-radius:99px;background:#fff}
.vp-root .range.thin::-webkit-slider-runnable-track{height:3px;background:linear-gradient(to right,#fff var(--p,0%),rgba(255,255,255,.25) var(--p,0%))}
.vp-root .range.thin::-webkit-slider-thumb{width:16px;height:16px;margin-top:-6.5px;background:#fff;transition:transform .18s cubic-bezier(.2,.9,.3,1),box-shadow .18s}
.vp-root .range.thin:hover::-webkit-slider-thumb,.vp-root .range.thin:active::-webkit-slider-thumb{transform:scale(1.35);box-shadow:0 0 0 6px rgba(255,255,255,.18)}
.vp-root .range.thin::-moz-range-track{height:3px}.vp-root .range.thin::-moz-range-progress{height:3px;background:#fff}
@media (orientation:portrait){
.vp-root .vp-fullscreen .vp-video{inset:0;width:100%;height:100%;object-fit:contain;object-position:center 42%}
.vp-root .vp-fullscreen .vp-center-controls{top:42%;gap:3.5rem}
.vp-root .vp-fullscreen .vp-center-controls button{transform:scale(1.12)}
.vp-root .vp-fullscreen .vp-subtitles{top:calc(42% + 28.125vw + 1rem);bottom:auto;transform:none;padding-left:1.25rem;padding-right:1.25rem}
.vp-root .vp-fullscreen .vp-top-shade{height:9rem}
.vp-root .vp-fullscreen .vp-controls-bottom{padding-bottom:max(2rem,calc(env(safe-area-inset-bottom,0px) + 1rem));padding-left:1.1rem;padding-right:1.1rem}
}
@media (orientation:landscape){
.vp-root .vp-fullscreen .vp-video{inset:0;height:100%;width:100%;object-fit:contain;object-position:center}
.vp-root .vp-fullscreen .vp-top-shade{height:56px}
.vp-root .vp-fullscreen .vp-bottom-shade{height:70px}
.vp-root .vp-fullscreen .vp-controls-top{padding-top:max(.5rem,env(safe-area-inset-top,0px));padding-right:max(1rem,env(safe-area-inset-right,0px));padding-left:max(1rem,env(safe-area-inset-left,0px))}
.vp-root .vp-fullscreen .vp-controls-bottom{padding-right:max(1rem,env(safe-area-inset-right,0px));padding-bottom:max(.5rem,env(safe-area-inset-bottom,0px));padding-left:max(1rem,env(safe-area-inset-left,0px))}
}
@media (prefers-reduced-motion: reduce){.vp-root *,.vp-root *::before,.vp-root *::after{animation-duration:.01ms!important;animation-delay:0ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
`;

/* ===================== ÍCONOS ===================== */
type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 22): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
});
const I = {
  PlayIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={2.2} fill="currentColor"><path d="M8 5.6c0-.86.93-1.4 1.68-.97l9.4 5.4c.75.43.75 1.51 0 1.94l-9.4 5.4c-.75.43-1.68-.11-1.68-.97V5.6Z" /></svg>),
  PauseIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} stroke="none" fill="currentColor"><rect x="6" y="4" width="4.2" height="16" rx="1.4" /><rect x="13.8" y="4" width="4.2" height="16" rx="1.4" /></svg>),
  Seek: ({ size, dir, ...p }: P & { dir: 1 | -1 }) => (
    <svg {...base(size)} {...p} strokeWidth={1.7}>
      <g transform={dir === 1 ? "translate(24 0) scale(-1 1)" : undefined}><path d="M5.2 8.6A8 8 0 1 1 4 12.6" /><path d="M4.6 4.4v4.4H9" /></g>
      <text x="12" y="15.6" textAnchor="middle" fontSize="7.4" fontWeight="700" fill="currentColor" stroke="none" fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Rounded', system-ui, sans-serif">10</text>
    </svg>),
  VolumeIcon: ({ size, level = 1, ...p }: P & { level?: number }) => (
    <svg {...base(size)} {...p}>
      <path d="M3.5 9.6v4.8c0 .5.4.9.9.9h2.7l4.3 3.6c.6.5 1.5.07 1.5-.7V5.8c0-.77-.9-1.2-1.5-.7L7.1 8.7H4.4c-.5 0-.9.4-.9.9Z" fill="currentColor" stroke="none" />
      {level === 0 ? (<><path d="m16.5 9.5 5 5" /><path d="m21.5 9.5-5 5" /></>) : (<><path d="M16 9.2a4 4 0 0 1 0 5.6" />{level > 0.5 && <path d="M18.7 6.5a7.8 7.8 0 0 1 0 11" />}</>)}
    </svg>),
  ExpandIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M14.5 4h5.5v5.5" /><path d="M20 4l-6 6" /><path d="M9.5 20H4v-5.5" /><path d="M4 20l6-6" /></svg>),
  CollapseIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M20 10h-6V4" /><path d="M14 10l6-6" /><path d="M4 14h6v6" /><path d="M10 14l-6 6" /></svg>),
  PipIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M20.5 11V7.5a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 7.5v8A2.5 2.5 0 0 0 6 18h3" /><rect x="12" y="13" width="9.5" height="7" rx="1.8" fill="currentColor" stroke="none" /><path d="M7 8.5l3.2 3.2M7 11.7V8.5h3.2" strokeWidth={1.6} /></svg>),
  GearIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={1.7}><path d="M19.21 9.29 L21.70 10.03 L21.70 13.97 L19.21 14.71 L19.01 15.18 L20.25 17.47 L17.47 20.25 L15.18 19.01 L14.71 19.21 L13.97 21.70 L10.03 21.70 L9.29 19.21 L8.82 19.01 L6.53 20.25 L3.75 17.47 L4.99 15.18 L4.79 14.71 L2.30 13.97 L2.30 10.03 L4.79 9.29 L4.99 8.82 L3.75 6.53 L6.53 3.75 L8.82 4.99 L9.29 4.79 L10.03 2.30 L13.97 2.30 L14.71 4.79 L15.18 4.99 L17.47 3.75 L20.25 6.53 L19.01 8.82Z" /><circle cx="12" cy="12" r="3.1" /></svg>),
  SubtitlesIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M6.5 4.5h11a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-5l-4 3v-3h-2a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3Z" /><path d="M7.5 10h3M13 10h3.5M7.5 13.3h5.5M15.5 13.3h1" /></svg>),
  QualityIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><rect x="3" y="4.5" width="18" height="12" rx="2.5" /><path d="M9 20h6M12 16.5V20" /></svg>),
  SpeedIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><circle cx="12" cy="12" r="8.75" /><path d="m12 12 3.6-3.6" /><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" /><path d="M12 5.6v1M6.4 12h-1M18.6 12h-1M7.5 7.5l.7.7" strokeWidth={1.5} /></svg>),
  ServerIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><rect x="3.5" y="4" width="17" height="6.5" rx="2" /><rect x="3.5" y="13.5" width="17" height="6.5" rx="2" /><path d="M7.5 7.25h.01M7.5 16.75h.01" strokeWidth={2.6} /></svg>),
  FontIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 19 9.5 5h1L16 19M6.2 14h7.6" /><path d="M17 11.5h4M19 9.5v8" /></svg>),
  NextIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} stroke="none" fill="currentColor"><path d="M4.5 6.1c0-.95 1.04-1.53 1.84-1.03l9.2 5.9a1.22 1.22 0 0 1 0 2.06l-9.2 5.9c-.8.5-1.84-.08-1.84-1.03V6.1Z" /><rect x="17" y="4.6" width="2.8" height="14.8" rx="1.2" /></svg>),
  CloseIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={2}><path d="M6 6l12 12M18 6 6 18" /></svg>),
  ChevronRightIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={2}><path d="m9.5 5.5 6.5 6.5-6.5 6.5" /></svg>),
  ChevronLeftIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={2.1}><path d="M15 5.5 8.5 12l6.5 6.5" /></svg>),
  CheckIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p} strokeWidth={2.2}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>),
  SunIcon: ({ size, ...p }: P) => (<svg {...base(size)} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg>),
};

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const fmt = (s: number) => {
  if (!isFinite(s) || s < 0) return "0:00";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
  return (h ? `${h}:${String(m).padStart(2, "0")}` : `${m}`) + `:${String(x).padStart(2, "0")}`;
};
let fsCarry = 0;
const LANDSCAPE_PHONE = "(orientation: landscape) and (max-height: 520px)";

type Panel = null | "settings" | "subtitles" | "font" | "quality" | "speed" | "server";

function Btn({ label, onClick, children, className = "" }: { label: string; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" aria-label={label} title={label} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={`press grid place-items-center rounded-full text-white outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/40 ${className}`}>
      {children}
    </button>
  );
}

export type VideoPlayerProps = {
  source: ZenSource | null; servers: ZenServer[]; poster?: string; loadingMsg?: string | null; errorMsg?: string | null;
  startAt?: number; title?: string | undefined;
  onPickServer: (id: string) => void; autoServer?: boolean; onFail: (at: number) => void; onNext?: (() => void) | undefined;
  skip?: { start: number; end: number } | null | undefined;
  onProgress: (t: number, d: number) => void; onNearEnd: () => void; onEnded: () => void;
};

export function VideoPlayer(props: VideoPlayerProps) {
  const { source, servers, poster, startAt = 0, onProgress, onNearEnd, onEnded } = props;
  const prefs = usePrefs();
  const wrap = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<any>(null);
  const hideT = useRef(0), hudT = useRef(0);
  const failRef = useRef(props.onFail); failRef.current = props.onFail;
  const nearSent = useRef(false), lastSave = useRef(0);

  const [speed, setSpeedS] = useState(1);
  const speedRef = useRef(1); speedRef.current = speed;
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [time, setTime] = useState(0);
  const [scrubPreview, setScrubPreview] = useState<number | null>(null);
  const scrubRef = useRef<number | null>(null);
  const rangeDragging = useRef(false);
  const [dur, setDur] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolumeS] = useState(1);
  const [muted, setMuted] = useState(false);
  const [bright, setBright] = useState(1);
  const [fs, setFs] = useState(() => typeof window !== "undefined" && Date.now() - fsCarry < 4000);
  const fsRef = useRef(fs); fsRef.current = fs;
  // Phone turned sideways: the player fills the whole screen automatically, like any video app.
  const [sideways, setSideways] = useState(false);
  const [landscape, setLandscape] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(LANDSCAPE_PHONE);
    const orientation = window.matchMedia("(orientation: landscape)");
    const on = () => { setSideways(mq.matches); setLandscape(orientation.matches); };
    on(); mq.addEventListener("change", on); orientation.addEventListener("change", on);
    return () => { mq.removeEventListener("change", on); orientation.removeEventListener("change", on); };
  }, []);
  const immersive = fs || sideways;
  // True only while the browser's real Fullscreen API is active, so iOS video events cannot reset the emulated mode.
  const nativeFsRef = useRef(false);
  useEffect(() => () => { fsCarry = fsRef.current ? Date.now() : 0; }, []);
  const [show, setShow] = useState(true);
  const showRef = useRef(true); showRef.current = show;
  const [panel, setPanel] = useState<Panel>(null);
  const [panelOut, setPanelOut] = useState(false);
  const [panelDir, setPanelDir] = useState<1 | -1>(1);
  const [nav, setNav] = useState(false);
  const [flash, setFlash] = useState<null | { k: number; side: "l" | "r" | "c"; on?: boolean; n?: number }>(null);
  const [hud, setHud] = useState<string | null>(null);
  const [holding, setHolding] = useState(false);
  const [levels, setLevels] = useState<{ id: number; label: string }[]>([]);
  const [level, setLevel] = useState(-1);
  const [subIdx, setSubIdx] = useState(0);
  const [cue, setCue] = useState("");

  const showHud = useCallback((t: string) => { setHud(t); window.clearTimeout(hudT.current); hudT.current = window.setTimeout(() => setHud(null), 900); }, []);
  const poke = useCallback(() => {
    setShow(true); window.clearTimeout(hideT.current);
    hideT.current = window.setTimeout(() => {
      const el = video.current;
      if (el && scrubRef.current === null && shouldAutoHideControls(el.paused)) setShow(false);
    }, controlsHideDelay(landscape));
  }, [landscape]);

  const previewScrub = (target: number) => {
    scrubRef.current = target; setScrubPreview(target);
    setShow(true); window.clearTimeout(hideT.current);
  };
  const finishScrub = (commit: boolean) => {
    const target = scrubRef.current;
    if (commit && target !== null && video.current) {
      video.current.currentTime = target; setTime(target);
      onProgress(target, video.current.duration || 0);
    }
    scrubRef.current = null; rangeDragging.current = false; setScrubPreview(null); poke();
  };

  /* --- Fuente: HLS con hls.js, MP4 / HLS nativo en Safari. Reanuda en startAt y salta a respaldo si falla. --- */
  useEffect(() => {
    const el = video.current;
    if (!el || !source) return;
    scrubRef.current = null; rangeDragging.current = false; setScrubPreview(null);
    setWaiting(true); setLevels([]); setLevel(-1); setSubIdx(source.subtitles.length ? 0 : -1); setCue("");
    nearSent.current = false;
    let alive = true, started = false;
    const resume = () => { if (startAt > 1 && Math.abs(el.currentTime - startAt) > 1) el.currentTime = startAt; el.playbackRate = speedRef.current; (el as HTMLVideoElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = false; el.preservesPitch = false; };
    el.addEventListener("loadedmetadata", resume, { once: true });
    const onCan = () => { started = true; };
    el.addEventListener("canplay", onCan);
    const stall = window.setTimeout(() => { if (alive && !started) failRef.current(el.currentTime || startAt); }, 15_000);
    let freeze = 0, nudged = false;
    const onWait = () => { window.clearTimeout(freeze); if (!started) return; freeze = window.setTimeout(() => {
      if (!alive || (!el.paused && el.readyState >= 3)) return;
      if (!nudged) { nudged = true; hlsRef.current?.startLoad(el.currentTime); el.currentTime = el.currentTime + 0.1; onWait(); return; }
      failRef.current(el.currentTime);
    }, 7_000); };
    const onFlow = () => { window.clearTimeout(freeze); nudged = false; };
    el.addEventListener("waiting", onWait); el.addEventListener("playing", onFlow); el.addEventListener("timeupdate", onFlow);
    el.preload = "auto";
    if (source.type === "mp4" || el.canPlayType("application/vnd.apple.mpegurl")) {
      el.src = source.src; void el.play().catch(() => {});
    } else {
      void import("hls.js").then(({ default: Hls }) => {
        if (!alive) return;
        if (!Hls.isSupported()) { failRef.current(startAt); return; }
        const h = new Hls({ startFragPrefetch: true, capLevelToPlayerSize: true, maxBufferLength: 45, maxMaxBufferLength: 120, backBufferLength: 30, maxBufferHole: 0.5, nudgeMaxRetry: 8, fragLoadingMaxRetry: 8, levelLoadingMaxRetry: 6, manifestLoadingMaxRetry: 4 });
        let mediaRetry = 0, netRetry = 0;
        h.on(Hls.Events.ERROR, (_e: unknown, d: any) => {
          if (!d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetry++ < 3) return h.recoverMediaError();
          if (d.type === Hls.ErrorTypes.NETWORK_ERROR && netRetry++ < 3) return h.startLoad(el.currentTime);
          failRef.current(el.currentTime || startAt);
        });
        h.on(Hls.Events.MANIFEST_PARSED, () => {
          setLevels(h.levels.map((l: any, i: number) => ({ id: i, label: l.height ? `${l.height}p` : `${Math.round((l.bitrate || 0) / 1000)}k` })).reverse());
          void el.play().catch(() => {});
        });
        h.loadSource(source.src); h.attachMedia(el); hlsRef.current = h;
      });
    }
    return () => {
      alive = false; window.clearTimeout(stall); window.clearTimeout(freeze);
      el.removeEventListener("waiting", onWait); el.removeEventListener("playing", onFlow); el.removeEventListener("timeupdate", onFlow);
      el.removeEventListener("loadedmetadata", resume); el.removeEventListener("canplay", onCan);
      hlsRef.current?.destroy(); hlsRef.current = null; el.removeAttribute("src"); el.load();
    };
  }, [source, startAt]);

  /* --- Subtítulos dibujados por nosotros (respetan fuente y tamaño). --- */
  useEffect(() => {
    const el = video.current; if (!el) return;
    const tracks = Array.from(el.textTracks);
    tracks.forEach((t, i) => { t.mode = i === subIdx ? "hidden" : "disabled"; });
    const t = tracks[subIdx];
    if (!t) { setCue(""); return; }
    const on = () => setCue(Array.from(t.activeCues ?? []).map((c: any) => c.text).join("\n").replace(/<[^>]+>/g, ""));
    t.addEventListener("cuechange", on);
    return () => t.removeEventListener("cuechange", on);
  }, [subIdx, source]);

  /* --- Pantalla completa (emulada en iOS para no abrir QuickTime). --- */
  useEffect(() => {
    const el = video.current as any; if (!el) return;
    const on = () => { try { el.webkitExitFullscreen?.(); } catch { /* */ } setFs(true); };
    el.addEventListener("webkitbeginfullscreen", on);
    return () => el.removeEventListener("webkitbeginfullscreen", on);
  }, []);
  useEffect(() => {
    if (!immersive) return;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [immersive]);
  useEffect(() => {
    const on = () => {
      const active = !!(document.fullscreenElement || (document as any).webkitFullscreenElement);
      if (active) { nativeFsRef.current = true; return; }
      // Only leave when the user exits a real fullscreen (Android/desktop); emulated iOS fullscreen stays on.
      if (nativeFsRef.current) { nativeFsRef.current = false; setFs(false); fsCarry = 0; }
    };
    document.addEventListener("fullscreenchange", on); document.addEventListener("webkitfullscreenchange", on);
    return () => { document.removeEventListener("fullscreenchange", on); document.removeEventListener("webkitfullscreenchange", on); };
  }, []);
  const toggleFs = async () => {
    const next = !fs; setFs(next);
    const o = (screen as any).orientation;
    try {
      if (next) { const el = wrap.current as any; if (el?.requestFullscreen && document.fullscreenEnabled && !document.fullscreenElement) await el.requestFullscreen().catch(() => {}); await o?.lock?.("landscape").catch?.(() => {}); }
      else { o?.unlock?.(); if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); }
    } catch { /* no permitido */ }
    poke();
  };
  const pip = async () => {
    const el = video.current as any; if (!el) return;
    try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else if (el.requestPictureInPicture) await el.requestPictureInPicture(); else el.webkitSetPresentationMode?.("picture-in-picture"); } catch { showHud("PiP no disponible"); }
  };

  useEffect(() => () => { window.clearTimeout(hideT.current); window.clearTimeout(hudT.current); }, []);
  useEffect(() => { if (!playing) { setShow(true); window.clearTimeout(hideT.current); } else poke(); }, [playing, poke]);
  useEffect(() => { if (!panelOut) return; const t = setTimeout(() => { setPanel(null); setPanelOut(false); }, 300); return () => clearTimeout(t); }, [panelOut]);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 650); return () => clearTimeout(t); }, [flash]);

  const openPanel = (p: Panel, dir: 1 | -1 = 1) => { setNav(panel !== null); setPanelDir(dir); setPanelOut(false); setPanel(p); poke(); };
  const closePanel = () => { if (panel) setPanelOut(true); poke(); };

  const toggle = () => { const v = video.current; if (!v) return; const next = v.paused; if (next) void v.play().catch(() => {}); else v.pause(); setFlash({ k: Date.now(), side: "c", on: next }); poke(); };
  const seek = (d: number) => { const v = video.current; if (!v) return; v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + d)); setFlash({ k: Date.now(), side: d < 0 ? "l" : "r" }); poke(); };
  const setSpeed = (r: number) => { if (video.current) video.current.playbackRate = r; setSpeedS(r); };
  const setVolume = (x: number) => { const n = Math.max(0, Math.min(1, x)); const v = video.current; if (v) { v.volume = n; v.muted = n === 0; } setVolumeS(n); setMuted(n === 0); };
  const toggleMute = () => { const v = video.current; if (!v) return; v.muted = !v.muted; setMuted(v.muted); poke(); };
  const pickLevel = (id: number) => { if (hlsRef.current) hlsRef.current.currentLevel = id; setLevel(id); };

  /* --- Gestos: toque = controles, doble toque = ±10 s, mantener = 2x, deslizar lateral = brillo / volumen. --- */
  type G = { id: number; x: number; y: number; w: number; h: number; mode: null | "hold" | "bright" | "vol" | "scrub" | "dead"; base: number; timer: number; prev: number };
  const g = useRef<G | null>(null);
  // Android/Safari fire compatibility mouse events after a tap; without this guard the synthetic
  // mousemove re-shows the controls a beat before the tap handler reads them, so a tap that should
  // reveal the controls hides them instead.
  const lastTouch = useRef(0);
  const markTouch = (t: string) => { if (t !== "mouse") lastTouch.current = Date.now(); };
  const pokeFromMouse = useCallback((e: RME<HTMLDivElement>) => {
    const pt = (e.nativeEvent as MouseEvent & { pointerType?: string }).pointerType;
    if (pt && pt !== "mouse") return;
    if (Date.now() - lastTouch.current < 800) return;
    poke();
  }, [poke]);
  const lastTap = useRef<{ t: number; side: number; timer: number }>({ t: 0, side: 0, timer: 0 });
  const holdRef = useRef(false);
  const endHold = (s: G) => {
    const v = video.current; if (v && v.playbackRate !== s.prev) v.playbackRate = s.prev;
    window.setTimeout(() => { holdRef.current = false; }, 300);
    requestAnimationFrame(() => requestAnimationFrame(() => setHolding(false)));
  };
  const onDown = (e: RPE<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    markTouch(e.pointerType);
    if (g.current) { const s = g.current; window.clearTimeout(s.timer); if (s.mode === "hold") endHold(s); if (s.mode === "scrub") finishScrub(false); s.mode = "dead"; return; }
    const r = e.currentTarget.getBoundingClientRect();
    const st: G = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height, mode: null, base: video.current?.currentTime ?? 0, timer: 0, prev: speedRef.current };
    st.timer = window.setTimeout(() => {
      const v = video.current;
      if (!g.current || g.current.mode || !v || v.paused) return;
      g.current.mode = "hold"; holdRef.current = true;
      if (v.playbackRate !== 2) v.playbackRate = 2;
      requestAnimationFrame(() => requestAnimationFrame(() => { setHolding(true); setHud(null); }));
    }, 450);
    g.current = st;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ }
  };
  const onMove = (e: RPE<HTMLDivElement>) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId || s.mode === "hold" || s.mode === "dead") return;
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - r.left - s.x, dy = e.clientY - r.top - s.y;
    if (!s.mode) {
      if (s.y >= s.h * 0.5 && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) && Number.isFinite(video.current?.duration) && (video.current?.duration ?? 0) > 0) {
        window.clearTimeout(s.timer); window.clearTimeout(lastTap.current.timer); s.mode = "scrub";
      } else if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.3) {
        window.clearTimeout(s.timer);
        if (s.x < s.w * 0.4) { s.mode = "bright"; s.base = bright; }
        else if (s.x > s.w * 0.6) { s.mode = "vol"; s.base = muted ? 0 : volume; }
        else s.mode = "dead";
      } else if (Math.abs(dx) > 14) { window.clearTimeout(s.timer); s.mode = "dead"; }
      if (s.mode !== "scrub") return;
    }
    if (s.mode === "scrub") {
      previewScrub(scrubTarget(s.base, dx, s.w, video.current?.duration ?? 0));
      return;
    }
    const delta = -dy / (s.h * 0.75);
    if (s.mode === "bright") { const b = Math.max(0.2, Math.min(1.5, s.base + delta)); setBright(b); showHud(`Brillo ${Math.round(b * 100)}%`); }
    else if (s.mode === "vol") { const n = Math.max(0, Math.min(1, s.base + delta)); setVolume(n); showHud(`Volumen ${Math.round(n * 100)}%`); }
  };
  const onUp = (e: RPE<HTMLDivElement>) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    markTouch(e.pointerType);
    g.current = null; window.clearTimeout(s.timer);
    if (s.mode === "hold") { endHold(s); return; }
    if (s.mode === "scrub") {
      const r = e.currentTarget.getBoundingClientRect();
      previewScrub(scrubTarget(s.base, e.clientX - r.left - s.x, s.w, video.current?.duration ?? 0));
      finishScrub(true); return;
    }
    if (s.mode) return;
    if (panel) { closePanel(); return; }
    const coarse = e.pointerType !== "mouse";
    const side = s.x < s.w * 0.35 ? -1 : s.x > s.w * 0.65 ? 1 : 0;
    const now = Date.now(), lt = lastTap.current;
    if (side && lt.side === side && now - lt.t < 300) {
      window.clearTimeout(lt.timer); lastTap.current = { t: now, side, timer: 0 };
      seek(side * 10); return;
    }
    window.clearTimeout(lt.timer);
    lastTap.current = { t: now, side, timer: window.setTimeout(() => {
      if (!coarse) { toggle(); return; }
      if (showRef.current && video.current && !video.current.paused) { window.clearTimeout(hideT.current); setShow(false); return; }
      poke();
    }, side ? 300 : 0) };
  };
  const onCancel = () => { const s = g.current; if (!s) return; lastTouch.current = Date.now(); window.clearTimeout(s.timer); if (s.mode === "hold") endHold(s); if (s.mode === "scrub") finishScrub(false); g.current = null; };

  /* --- Teclado en escritorio. --- */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if ((t && (t.tagName === "INPUT" && (t as HTMLInputElement).type !== "range" || t.tagName === "TEXTAREA" || t.isContentEditable)) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === " " || e.key === "k") { e.preventDefault(); toggle(); }
      else if (e.key === "ArrowLeft" || e.key === "j") { e.preventDefault(); seek(-10); }
      else if (e.key === "ArrowRight" || e.key === "l") { e.preventDefault(); seek(10); }
      else if (e.key === "f") void toggleFs();
      else if (e.key === "m") toggleMute();
      else if (e.key === "Escape") { closePanel(); if (fs) void toggleFs(); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });

  /* --- Saltar intro y siguiente episodio. --- */
  const skipped = useRef(false);
  useEffect(() => { skipped.current = false; }, [source?.src]);
  useEffect(() => {
    const sk = props.skip;
    if (!prefs.autoSkip || !sk || skipped.current || !video.current) return;
    if (time >= sk.start && time < sk.end - 1) { skipped.current = true; video.current.currentTime = Math.min(dur || sk.end, sk.end); showHud("Intro saltada"); }
  }, [time, prefs.autoSkip, props.skip, dur, showHud]);
  const handleEnded = () => { if (props.onNext && prefs.autoNext) props.onNext(); else onEnded(); };

  const subs = source?.subtitles ?? [];
  const subLabel = source?.burned ? "Español · Integrados" : subIdx < 0 ? "Desactivados" : subs[subIdx]?.label ?? "Desactivados";
  const font = SUB_FONTS.find((f) => f.id === prefs.subFont) ?? SUB_FONTS[0]!;
  const big = prefs.subSize === "lg";
  const subStyle = subtitleStyle(prefs, font.css);
  const displayTime = scrubPreview ?? time;
  const pct = dur ? (displayTime / dur) * 100 : 0;
  const volLevel = muted ? 0 : volume;
  const visible = !holding && (show || !playing || panel !== null);
  const qualityLabel = level < 0 ? "Auto" : levels.find((l) => l.id === level)?.label ?? "Auto";
  const curServer = servers.find((s) => s.id === source?.id)?.label ?? source?.label ?? "—";
  const overlayMsg = props.errorMsg || (!source ? props.loadingMsg || "Buscando servidor…" : null);

  return (
    <div className="vp-root h-full w-full" onContextMenu={(e) => e.preventDefault()}>
      <style>{PLAYER_CSS}</style>
      <div ref={wrap} onMouseMove={pokeFromMouse}
        className={`vp-stage group relative w-full overflow-hidden ${immersive ? "vp-fullscreen fixed inset-0 z-[9999] h-[100dvh] w-screen" : "h-full aspect-video"} ${visible ? "" : "cursor-none"}`}>
        <video ref={video} playsInline webkit-playsinline="true" x-webkit-airplay="deny" disablePictureInPicture={false} preload="auto"
          controlsList="nofullscreen nodownload noremoteplayback" crossOrigin="anonymous"
          className="vp-video absolute inset-0 h-full w-full object-contain" poster={poster || undefined}
          style={{ filter: bright !== 1 ? `brightness(${bright})` : undefined }}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onWaiting={() => { if (!holdRef.current) setWaiting(true); }} onPlaying={() => setWaiting(false)} onCanPlay={() => setWaiting(false)}
          onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
          onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
          onProgress={(e) => { const b = e.currentTarget.buffered; if (b.length) setBuffered(b.end(b.length - 1)); }}
          onError={() => source && failRef.current(video.current?.currentTime || startAt)}
          onEnded={handleEnded}
          onTimeUpdate={(e) => {
            const el = e.currentTarget; setTime(el.currentTime);
            if (el.duration && el.duration - el.currentTime < 180 && !nearSent.current) { nearSent.current = true; onNearEnd(); }
            if (Math.abs(el.currentTime - lastSave.current) >= 10) { lastSave.current = el.currentTime; onProgress(el.currentTime, el.duration || 0); }
          }}>
          {subs.map((s) => <track key={s.src} kind="subtitles" label={s.label} srcLang="es" src={s.src} />)}
        </video>

        {/* capa de gestos */}
        <div className="absolute inset-0 touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
          onDoubleClick={(e) => { if ((e.nativeEvent as PointerEvent).pointerType !== "touch" && !("ontouchstart" in window)) void toggleFs(); }} />

        {cue && (
          <div className={`vp-subtitles pointer-events-none absolute inset-x-0 flex justify-center px-6 transition-all duration-300 ${prefs.subPos === "high" ? (visible ? "bottom-32 md:bottom-36" : "bottom-16") : visible ? "bottom-24 md:bottom-28" : "bottom-6"}`}>
            <span className={`whitespace-pre-line rounded-lg px-3 py-1 text-center ${big ? "text-lg md:text-2xl" : "text-sm md:text-xl"}`} style={subStyle}>{cue}</span>
          </div>
        )}

        {(waiting || !source) && !props.errorMsg && !holding && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="flex flex-col items-center gap-3"><div className="vp-loader" />{overlayMsg && <p className="text-sm font-medium text-white/80">{overlayMsg}</p>}</div></div>
        )}
        {props.errorMsg && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-8 text-center"><p className="rounded-2xl bg-black/70 px-4 py-3 text-sm font-medium text-white">{props.errorMsg}</p></div>
        )}

        {holding && (
          <div className="pointer-events-none absolute inset-x-0 top-5 flex justify-center"><span className="flex items-center gap-2 rounded-full bg-neutral-900 px-4 py-1.5 text-sm font-semibold text-white"><I.SpeedIcon size={16} /> Velocidad 2x</span></div>
        )}
        {hud && !holding && (
          <div className="pointer-events-none absolute inset-x-0 top-5 flex justify-center"><span className="rounded-full bg-neutral-900/90 px-4 py-1.5 text-sm font-semibold tabular-nums text-white">{hud}</span></div>
        )}
        {scrubPreview !== null && (
          <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="rounded-md bg-popover px-4 py-2 text-lg font-semibold tabular-nums text-popover-foreground shadow-lg">{fmt(scrubPreview)}</span>
          </div>
        )}

        {flash && flash.side !== "c" && (
          <div key={flash.k} className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${flash.side === "l" ? "left-[12%]" : "right-[12%]"}`}>
            <div className="anim-pop grid h-20 w-20 place-items-center rounded-full bg-white/20 text-white">{flash.side === "l" ? <I.Seek dir={-1} size={30} /> : <I.Seek dir={1} size={30} />}</div>
          </div>
        )}
        {flash && flash.side === "c" && (
          <div key={flash.k} className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="anim-center grid h-20 w-20 place-items-center rounded-full bg-black/60 text-white">{flash.on ? <I.PlayIcon size={34} className="translate-x-[2px]" /> : <I.PauseIcon size={32} />}</div>
          </div>
        )}

        {/* overlay */}
        <div className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out ${visible ? "opacity-100" : "opacity-0"}`}>
          <div className="vp-top-shade absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 to-transparent" />
          <div className="vp-bottom-shade absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/80 to-transparent" />

          <div className={`vp-controls-top absolute inset-x-0 top-0 flex items-center gap-2 px-3 pt-3 transition-all duration-300 ease-out md:px-6 md:pt-5 ${visible ? "pointer-events-auto translate-y-0" : "-translate-y-5"}`}>
            <p className="m-0 min-w-0 flex-1 truncate text-sm font-semibold leading-5 text-white drop-shadow md:text-lg" title={props.title}>{props.title ?? ""}</p>
            <Btn label="Imagen en imagen" onClick={pip} className="h-10 w-10 shrink-0"><I.PipIcon size={24} /></Btn>
            <Btn label="Ajustes" onClick={() => (panel ? closePanel() : openPanel("settings"))} className="h-10 w-10 shrink-0"><span className={`grid place-items-center ${panel === "settings" ? "anim-spin" : ""}`}><I.GearIcon size={22} /></span></Btn>
            <Btn label={fs ? "Salir de pantalla completa" : "Pantalla completa"} onClick={() => void toggleFs()} className="h-10 w-10 shrink-0">{fs ? <I.CollapseIcon size={22} /> : <I.ExpandIcon size={22} />}</Btn>
          </div>

          <div className={`vp-center-controls absolute left-1/2 top-1/2 flex h-fit w-fit -translate-x-1/2 -translate-y-1/2 items-center gap-12 transition-all duration-300 ease-out md:gap-24 ${visible && !waiting ? "pointer-events-auto scale-100 opacity-100" : "scale-90 opacity-0"}`}>
            <Btn label="Retroceder 10 segundos" onClick={() => seek(-10)} className="h-12 w-12 drop-shadow-lg"><I.Seek dir={-1} size={34} /></Btn>
            <Btn label={playing ? "Pausar" : "Reproducir"} onClick={toggle} className="h-16 w-16 drop-shadow-lg md:h-20 md:w-20">
              <span key={playing ? "pause" : "play"} className="anim-swap grid place-items-center">{playing ? <I.PauseIcon size={44} /> : <I.PlayIcon size={46} className="translate-x-[3px]" />}</span>
            </Btn>
            <Btn label="Adelantar 10 segundos" onClick={() => seek(10)} className="h-12 w-12 drop-shadow-lg"><I.Seek dir={1} size={34} /></Btn>
          </div>

          <div className={`vp-controls-bottom absolute inset-x-0 bottom-0 px-3 pb-2 transition-all duration-300 ease-out md:px-6 md:pb-4 ${visible ? "pointer-events-auto translate-y-0" : "translate-y-6"}`} onPointerDown={(e) => e.stopPropagation()}>
            <div className="flex justify-between px-0.5 text-xs font-medium tabular-nums text-white md:text-sm"><span>{fmt(displayTime)}</span><span>{fmt(dur)}</span></div>
            <div className="relative flex items-center">
              <div className="pointer-events-none absolute inset-x-0 h-[3px] rounded-full" style={{ background: `linear-gradient(to right, rgba(255,255,255,.45) ${dur ? (buffered / dur) * 100 : 0}%, transparent 0)` }} />
              <input aria-label="Progreso" type="range" min={0} max={dur || 0} step={0.1} value={displayTime}
                onPointerDown={(e) => { rangeDragging.current = true; previewScrub(time); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Synthetic or canceled pointer. */ } }}
                onPointerUp={() => finishScrub(true)} onPointerCancel={() => finishScrub(false)}
                onLostPointerCapture={() => { if (rangeDragging.current) finishScrub(false); }}
                onChange={(e) => { const target = +e.target.value; previewScrub(target); if (!rangeDragging.current) finishScrub(true); }}
                style={{ ["--p" as string]: `${pct}%` }} className="range thin relative w-full" />
            </div>
            <div className="mt-1 flex items-center justify-between gap-1 text-white md:justify-end md:gap-8">
              <LabelBtn label={`${speed}×`} active={panel === "speed"} onClick={() => openPanel("speed")}><I.SpeedIcon size={24} /></LabelBtn>
              <LabelBtn label={muted || volume === 0 ? "Sonido" : "Silenciar"} hideText onClick={toggleMute}>
                <span key={muted ? "muted" : "on"} className={`grid place-items-center ${muted ? "anim-shake" : "anim-swap"}`}><I.VolumeIcon size={24} level={volLevel} /></span>
              </LabelBtn>
              <LabelBtn label="Subtítulos" active={panel === "subtitles"} onClick={() => openPanel("subtitles")}><I.SubtitlesIcon size={24} /></LabelBtn>
              <LabelBtn label="Servidor" active={panel === "server"} onClick={() => openPanel("server")}><I.ServerIcon size={24} /></LabelBtn>
              <LabelBtn label="Siguiente" disabled={!props.onNext} onClick={() => props.onNext?.()}><I.NextIcon size={22} /></LabelBtn>
            </div>
          </div>
        </div>

        {panel && (
          <>
            <div className={`${panelOut ? "anim-fade-out" : "anim-fade"} absolute inset-0 z-40 bg-black/60`} onPointerDown={(e) => e.stopPropagation()} onClick={closePanel} />
            <div className={`vp-panel ${panelOut ? "anim-sheet-out" : "anim-sheet"} absolute inset-x-0 bottom-0 z-50 max-h-[85%] overflow-y-auto rounded-t-3xl bg-neutral-900/95 p-4 pb-6 backdrop-blur-xl md:inset-y-3 md:left-auto md:right-3 md:max-h-none md:w-[380px] md:rounded-3xl md:p-5`}
              onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
              <div key={panel} className={nav ? (panelDir === 1 ? "anim-push" : "anim-push-back") : undefined}>
                {panel === "settings" && (<>
                  <Header t="Configuración" close={closePanel} />
                  <div className="mb-2 flex items-center gap-3 px-2 py-2 text-white"><I.VolumeIcon size={20} level={volLevel} />
                    <input aria-label="Volumen" type="range" min={0} max={1} step={0.01} value={volLevel} onChange={(e) => setVolume(+e.target.value)} style={{ ["--p" as string]: `${volLevel * 100}%` }} className="range w-full" /></div>
                  <div className="mb-2 flex items-center gap-3 px-2 py-2 text-white"><I.SunIcon size={20} />
                    <input aria-label="Brillo" type="range" min={0.2} max={1.5} step={0.01} value={bright} onChange={(e) => setBright(+e.target.value)} style={{ ["--p" as string]: `${((bright - 0.2) / 1.3) * 100}%` }} className="range w-full" /></div>
                  <Row i={0} icon={<I.SubtitlesIcon size={21} />} label="Subtítulos" value={subLabel} onClick={() => openPanel("subtitles")} />
                  <Row i={1} icon={<I.FontIcon size={21} />} label="Estilo de subtítulos" value={`${font.label} · ${big ? "Grande" : "Mediano"}`} onClick={() => openPanel("font")} />
                  <Row i={2} icon={<I.QualityIcon size={21} />} label="Calidad" value={qualityLabel} onClick={() => openPanel("quality")} />
                  <Row i={3} icon={<I.SpeedIcon size={21} />} label="Velocidad de reproducción" value={`${speed}×`} onClick={() => openPanel("speed")} />
                  <Row i={4} icon={<I.ServerIcon size={21} />} label="Servidor" value={curServer} onClick={() => openPanel("server")} />
                </>)}
                {panel === "subtitles" && (<>
                  <Header t="Subtítulos" back={() => openPanel("settings", -1)} close={closePanel} />
                  {source?.burned ? <Option label="Español · Integrados" active onClick={() => {}} /> : (<>
                    <Option label="Desactivados" active={subIdx < 0} onClick={() => setSubIdx(-1)} i={0} />
                    {subs.map((s, j) => <Option key={s.src} label={s.label} active={subIdx === j} onClick={() => setSubIdx(j)} i={j + 1} />)}
                  </>)}
                </>)}
                {panel === "font" && (<>
                  <Header t="Estilo de subtítulos" back={() => openPanel("settings", -1)} close={closePanel} />
                  <div className="mb-3 grid grid-cols-2 gap-2">
                    {([["md", "Mediano"], ["lg", "Grande"]] as const).map(([id, l]) => (
                      <button key={id} onClick={() => setPref("subSize", id as never)} className={`press h-11 rounded-full text-[15px] font-semibold ${(id === "lg") === big ? "bg-white text-neutral-950" : "bg-neutral-800 text-white"}`}>{l}</button>))}
                  </div>
                  <div className="mb-3 grid h-20 place-items-center overflow-hidden rounded-xl bg-[linear-gradient(135deg,#3a3f4b,#c9b48a)] px-3">
                    <span className={`rounded-lg px-3 py-1 text-center ${big ? "text-lg" : "text-sm"}`} style={subStyle}>Así se verán tus subtítulos</span>
                  </div>
                  <StyleGroup title="Sombra" value={prefs.subShadow} onPick={(v) => setPref("subShadow", v as never)} items={[["none", "Sin sombra"], ["soft", "Sutil"], ["strong", "Intensa"], ["outline", "Contorno"], ["glow", "Brillo"], ["raised", "Relieve"]]} />
                  <StyleGroup title="Fondo" value={prefs.subBox} onPick={(v) => setPref("subBox", v as never)} items={[["none", "Transparente"], ["soft", "Suave"], ["blur", "Cristal"], ["solid", "Sólido"]]} />
                  <StyleGroup title="Color" value={prefs.subHue || prefs.subColor} onPick={(v) => { if (v in SUB_COLORS) { setPref("subColor", v as never); setPref("subHue", ""); } else setPref("subHue", v); }} items={[["white", "Blanco"], ["yellow", "Amarillo"], ["cyan", "Cian"], ["lime", "Lima"], ["#FF9FCB", "Rosa"], ["#FFB347", "Naranja"], ["#C7B8FF", "Lavanda"], ["#F5E6C8", "Crema"]]} />
                  <div className="mb-3">
                    <div className="mb-1.5 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-neutral-400"><span>Tamaño fino</span><span className="normal-case text-white">{Math.round(prefs.subScale * 100)}%</span></div>
                    <input type="range" min={0.8} max={1.6} step={0.05} value={prefs.subScale} onChange={(e) => setPref("subScale", Number(e.target.value))} className="range w-full" style={{ ["--p" as string]: `${((prefs.subScale - 0.8) / 0.8) * 100}%` }} aria-label="Tamaño de subtítulos" />
                  </div>
                  <StyleGroup title="Grosor" value={prefs.subWeight} onPick={(v) => setPref("subWeight", v as never)} items={[["500", "Normal"], ["700", "Negrita"], ["900", "Extra"]]} />
                  <StyleGroup title="Posición" value={prefs.subPos} onPick={(v) => setPref("subPos", v as never)} items={[["low", "Abajo"], ["high", "Más arriba"]]} />
                  <StyleGroup title="Mayúsculas" value={prefs.subCaps ? "on" : "off"} onPick={(v) => setPref("subCaps", v === "on")} items={[["off", "Normal"], ["on", "MAYÚSCULAS"]]} />
                  <button onClick={() => { setPref("subScale", 1); setPref("subWeight", "700"); setPref("subHue", ""); setPref("subCaps", false); setPref("subColor", "white"); setPref("subShadow", "soft"); setPref("subBox", "none"); setPref("subPos", "low"); }} className="press mb-3 h-10 w-full rounded-full bg-neutral-800 text-[14px] font-semibold text-white">Restablecer estilo</button>
                  <p className="mb-1 mt-1 px-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">Fuente</p>
                  {SUB_FONTS.map((f, j) => (
                    <button key={f.id} onClick={() => setPref("subFont", f.id as never)} style={{ ["--i" as string]: String(j), fontFamily: f.css }} className="press anim-rise flex w-full items-center justify-between rounded-xl px-3 py-3 text-[16px] text-white hover:bg-neutral-800">
                      {f.label}{prefs.subFont === f.id && <span className="anim-check"><I.CheckIcon size={18} /></span>}
                    </button>))}
                </>)}
                {panel === "quality" && (<>
                  <Header t="Calidad" back={() => openPanel("settings", -1)} close={closePanel} />
                  <Option label="Auto" active={level < 0} onClick={() => pickLevel(-1)} i={0} />
                  {levels.map((l, j) => <Option key={l.id} label={l.label} active={level === l.id} onClick={() => pickLevel(l.id)} i={j + 1} />)}
                  {!levels.length && <p className="px-3 py-2 text-sm text-neutral-400">Este servidor entrega una sola calidad.</p>}
                </>)}
                {panel === "speed" && (<>
                  <Header t="Velocidad" back={() => openPanel("settings", -1)} close={closePanel} />
                  {SPEEDS.map((s, j) => <Option key={s} label={s === 1 ? "Normal (1×)" : `${s}×`} active={speed === s} onClick={() => setSpeed(s)} i={j} />)}
                </>)}
                {panel === "server" && (<>
                  <Header t="Servidor" back={() => openPanel("settings", -1)} close={closePanel} />
                  <Option label={`Automático${props.autoServer ? "" : " (cascada)"}`} active={!!props.autoServer} onClick={() => { props.onPickServer("auto"); closePanel(); }} i={0} />
                  {servers.map((s, j) => (
                    <Option key={s.id} label={`${s.label}${s.label.includes("Castellano") ? "" : s.lang === "dub" ? " · Latino" : " · Sub"}${s.pending ? " · buscando" : ""}`} active={s.id === source?.id}
                      onClick={() => { props.onPickServer(s.id); closePanel(); }} i={j} />))}
                </>)}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const SUB_COLORS = { white: "#ffffff", yellow: "#FFE600", cyan: "#7FE7FF", lime: "#B6FF5C" } as const;
const SUB_SHADOWS = { none: "none", soft: "0 1px 3px rgba(0,0,0,.85)", strong: "0 2px 6px #000,0 0 10px rgba(0,0,0,.9)", glow: "0 0 6px rgba(0,0,0,.95),0 0 14px rgba(0,0,0,.7)", raised: "1px 1px 0 #000,2px 2px 0 #000,3px 3px 2px rgba(0,0,0,.6)", outline: "-1.5px -1.5px 0 #000,1.5px -1.5px 0 #000,-1.5px 1.5px 0 #000,1.5px 1.5px 0 #000,0 0 3px #000" } as const;
const SUB_BOXES = { none: "transparent", soft: "rgba(0,0,0,.55)", blur: "rgba(20,20,24,.45)", solid: "rgba(0,0,0,.92)" } as const;
function subtitleStyle(p: { subColor: string; subShadow: string; subBox: string; subScale: number; subWeight: string; subHue: string; subCaps: boolean }, fontFamily: string): CSSProperties {
  return {
    fontFamily,
    zoom: p.subScale || 1,
    fontWeight: Number(p.subWeight) || 700,
    textTransform: p.subCaps ? "uppercase" : undefined,
    letterSpacing: p.subCaps ? ".03em" : undefined,
    backdropFilter: p.subBox === "blur" ? "blur(10px)" : undefined,
    WebkitBackdropFilter: p.subBox === "blur" ? "blur(10px)" : undefined,
    color: p.subHue || (SUB_COLORS[p.subColor as keyof typeof SUB_COLORS] ?? SUB_COLORS.white),
    textShadow: SUB_SHADOWS[p.subShadow as keyof typeof SUB_SHADOWS] ?? SUB_SHADOWS.soft,
    background: SUB_BOXES[p.subBox as keyof typeof SUB_BOXES] ?? "transparent",
  };
}
function StyleGroup({ title, value, items, onPick }: { title: string; value: string; items: [string, string][]; onPick: (v: string) => void }) {
  return (
    <div className="mb-3">
      <p className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">{title}</p>
      <div className="flex flex-wrap gap-2">
        {items.map(([id, l]) => (
          <button key={id} onClick={() => onPick(id)} className={`press h-9 rounded-full px-3.5 text-[14px] font-semibold ${value === id ? "bg-white text-neutral-950" : "bg-neutral-800 text-white"}`}>{l}</button>))}
      </div>
    </div>
  );
}
function Header({ t, back, close }: { t: string; back?: () => void; close: () => void }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      {back && <button aria-label="Atrás" onClick={back} className="press -ml-1 grid h-9 w-9 place-items-center rounded-full text-white hover:bg-neutral-800"><I.ChevronLeftIcon size={20} /></button>}
      <h3 className="flex-1 text-xl font-bold text-white">{t}</h3>
      <button aria-label="Cerrar" onClick={close} className="press grid h-9 w-9 place-items-center rounded-full bg-neutral-800 text-white"><I.CloseIcon size={16} /></button>
    </div>
  );
}
function Row({ icon, label, value, onClick, i = 0 }: { icon: ReactNode; label: string; value?: string; onClick: () => void; i?: number }) {
  return (
    <button onClick={onClick} style={{ ["--i" as string]: String(i) }} className="press anim-rise flex w-full items-center gap-3 rounded-xl px-2 py-3.5 text-left text-white hover:bg-neutral-800">
      <span className="shrink-0">{icon}</span>
      <span className="flex-1 text-[15px] font-medium">{label}</span>
      {value && <span className="max-w-[45%] truncate text-sm text-neutral-400">{value}</span>}
      <I.ChevronRightIcon size={16} className="shrink-0 text-neutral-400" />
    </button>
  );
}
function Option({ label, active, onClick, i = 0 }: { label: string; active: boolean; onClick: () => void; i?: number }) {
  return (
    <button onClick={onClick} style={{ ["--i" as string]: String(i) }} className="press anim-rise flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-[15px] font-medium text-white hover:bg-neutral-800">
      {label}{active && <span className="anim-check"><I.CheckIcon size={18} /></span>}
    </button>
  );
}
function LabelBtn({ label, children, onClick, disabled, hideText, active }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean; hideText?: boolean; active?: boolean }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled}
      className={`press flex h-10 items-center gap-2 rounded-full px-1.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-white/10 md:text-base ${active ? "anim-glow bg-white/15" : ""} ${disabled ? "opacity-40" : ""}`}>
      {children}{!hideText && <span className="hidden sm:inline">{label}</span>}
    </button>
  );
}
