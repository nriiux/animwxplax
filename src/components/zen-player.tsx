import { useCallback, useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import { Play, Pause, X, Loader2, AlertCircle, ChevronLeft, ChevronRight } from "@/components/app-icons";
import { setPref, usePrefs } from "@/lib/prefs";

export type ZenSource = {
  id: string; label: string; type: "hls" | "mp4"; src: string; lang: "sub" | "dub";
  subtitles: { label: string; src: string }[]; burned?: boolean;
};
export type ZenServer = { id: string; label: string; lang: "sub" | "dub"; pending?: boolean };

export const SUB_FONTS: { id: string; label: string; css: string }[] = [
  { id: "sans", label: "Clásica", css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { id: "rounded", label: "Redonda", css: "ui-rounded, 'SF Pro Rounded', 'Nunito', 'Varela Round', system-ui, sans-serif" },
  { id: "serif", label: "Serif", css: "'New York', Georgia, 'Times New Roman', serif" },
  { id: "mono", label: "Monoespaciada", css: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace" },
  { id: "condensed", label: "Condensada", css: "'Arial Narrow', 'Roboto Condensed', 'Helvetica Neue', sans-serif" },
  { id: "bold", label: "Impacto", css: "Impact, 'Haettenschweiler', 'Arial Black', sans-serif" },
  { id: "hand", label: "Manuscrita", css: "'Marker Felt', 'Comic Sans MS', 'Chalkboard SE', cursive" },
  { id: "elegant", label: "Elegante", css: "Didot, 'Bodoni 72', 'Playfair Display', Garamond, serif" },
  { id: "outline", label: "Contorno", css: "system-ui, -apple-system, sans-serif" },
  { id: "box", label: "Con fondo", css: "system-ui, -apple-system, sans-serif" },
];
// Keeps fullscreen across the automatic jump to the next episode (the player remounts per episode).
let fsCarry = 0;
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
  return `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
};
const Gear = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </svg>
);

const Ico = ({ children, fill }: { children: React.ReactNode; fill?: boolean }) => (
  <svg viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const IPlay = () => <Ico fill><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5Z" stroke="none" /></Ico>;
const IPause = () => <Ico fill><rect x="6" y="4" width="4" height="16" rx="1.2" stroke="none" /><rect x="14" y="4" width="4" height="16" rx="1.2" stroke="none" /></Ico>;
const INext = () => <Ico fill><path d="M5 5.2v13.6a.9.9 0 0 0 1.4.75l9.6-6.8a.9.9 0 0 0 0-1.5L6.4 4.45A.9.9 0 0 0 5 5.2Z" stroke="none" /><rect x="17" y="4.5" width="2.6" height="15" rx="1" stroke="none" /></Ico>;
const IVol = ({ muted }: { muted: boolean }) => <Ico><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" />{muted ? <path d="m16 9.5 5 5m0-5-5 5" /> : <><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18.3 6.5a7.5 7.5 0 0 1 0 11" /></>}</Ico>;
const IBack = () => <Ico><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4v4.5h4.5" /><text x="12" y="15.6" fontSize="7.5" fontWeight="800" textAnchor="middle" fill="currentColor" stroke="none">10</text></Ico>;
const IFwd = () => <Ico><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 4v4.5h-4.5" /><text x="12" y="15.6" fontSize="7.5" fontWeight="800" textAnchor="middle" fill="currentColor" stroke="none">10</text></Ico>;
const ICam = () => <Ico fill><path d="M9 4.5h6l1.6 2.2H20a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 19.7H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 6.7h3.4z" stroke="none" /><circle cx="12" cy="13" r="3.4" fill="var(--background)" stroke="none" /></Ico>;
const IPip = () => <Ico><path d="M4 9V5h4M20 15v4h-4M4 5l5 5M20 19l-5-5" /><rect x="12.5" y="5" width="7.5" height="5.5" rx="1" fill="currentColor" /><rect x="4" y="13.5" width="7.5" height="5.5" rx="1" fill="currentColor" /></Ico>;
const IFull = ({ on }: { on: boolean }) => <Ico>{on ? <path d="M10 4v6H4M14 20v-6h6M10 10 4 4M14 14l6 6" /> : <path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5" />}</Ico>;
const ICine = () => <Ico><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="m3.5 17 5-5 4 4 2.5-2.5 5.5 5.5" fill="currentColor" /></Ico>;

export function ZenPlayer(props: {
  source: ZenSource | null; servers: ZenServer[]; poster?: string; loadingMsg?: string | null; errorMsg?: string | null;
  startAt?: number;
  onPickServer: (id: string) => void;
  /** Source failed or stalled: parent decides the backup; receives the exact second to resume from. */
  onFail: (at: number) => void;
  onNext?: (() => void) | undefined;
  skip?: { start: number; end: number } | null | undefined;
  onProgress: (t: number, d: number) => void; onNearEnd: () => void; onEnded: () => void;
}) {
  const { source, servers, poster, startAt = 0, onFail, onProgress, onNearEnd, onEnded } = props;
  const prefs = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const v = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<any>(null);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [ui, setUi] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [fs, setFs] = useState(() => typeof window !== "undefined" && Date.now() - fsCarry < 4000);
  const fsRef = useRef(fs); fsRef.current = fs;
  useEffect(() => () => { fsCarry = fsRef.current ? Date.now() : 0; }, []);
  const [rate, setRate] = useState(1);
  const [vol, setVol] = useState(1);
  const [bright, setBright] = useState(1);
  const [hud, setHud] = useState<string | null>(null);
  const [levels, setLevels] = useState<{ id: number; label: string }[]>([]);
  const [level, setLevel] = useState(-1);
  const [subIdx, setSubIdx] = useState(0);
  const [page, setPage] = useState<null | "subs" | "font" | "audio" | "quality" | "speed" | "server" | "view" | "look" | "sleep">(null);
  const [locked, setLocked] = useState(false);
  const [sleepAt, setSleepAt] = useState<number | "end" | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [cue, setCue] = useState("");
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(orientation: portrait)");
    const on = () => setPortrait(m.matches);
    on(); m.addEventListener("change", on); return () => m.removeEventListener("change", on);
  }, []);
  // No CSS rotation: the player fills the screen when the phone is physically turned to landscape.
  const rot = false; void portrait;
  const hideT = useRef(0), hudT = useRef(0);
  const nearSent = useRef(false), lastSave = useRef(0);
  const prefsRef = useRef(prefs); prefsRef.current = prefs;
  const failRef = useRef(onFail); failRef.current = onFail;

  const flash = useCallback((t: string) => { setHud(t); window.clearTimeout(hudT.current); hudT.current = window.setTimeout(() => setHud(null), 900); }, []);
  const poke = useCallback(() => {
    setUi(true); window.clearTimeout(hideT.current);
    hideT.current = window.setTimeout(() => { if (v.current && !v.current.paused) setUi(false); }, 1500);
  }, []);

  // Source attach (HLS via hls.js, MP4/Safari HLS natively). Resumes at startAt.
  useEffect(() => {
    const el = v.current;
    if (!el || !source) return;
    setWaiting(true); setLevels([]); setLevel(-1); setSubIdx(source.subtitles.length ? 0 : -1); setCue("");
    nearSent.current = false;
    let alive = true, started = false;
    const resume = () => { if (startAt > 1 && Math.abs(el.currentTime - startAt) > 1) el.currentTime = startAt; };
    el.addEventListener("loadedmetadata", resume, { once: true });
    const onPlay = () => { started = true; };
    el.addEventListener("canplay", onPlay);
    // Primary failed to start within 20 s: hand over to the backup at the same second.
    const stall = window.setTimeout(() => { if (alive && !started) failRef.current(el.currentTime || startAt); }, 12_000);
    // Mid-playback freeze: nudge first, then hand over to the next server at the same second.
    let freeze = 0, nudged = false;
    const onWait = () => { window.clearTimeout(freeze); if (!started) return; freeze = window.setTimeout(() => {
      if (!alive || !el.paused && el.readyState >= 3) return;
      if (!nudged) { nudged = true; hlsRef.current?.startLoad(el.currentTime); el.currentTime = el.currentTime + 0.1; onWait(); return; }
      failRef.current(el.currentTime);
    }, 6_000); };
    const onFlow = () => { window.clearTimeout(freeze); nudged = false; };
    el.addEventListener("waiting", onWait); el.addEventListener("playing", onFlow); el.addEventListener("timeupdate", onFlow);
    el.preload = "auto";
    if (source.type === "mp4" || el.canPlayType("application/vnd.apple.mpegurl")) {
      el.src = source.src;
      void el.play().catch(() => {});
    } else {
      void import("hls.js").then(({ default: Hls }) => {
        if (!alive) return;
        if (!Hls.isSupported()) { failRef.current(startAt); return; }
        const h = new Hls({ startFragPrefetch: true, capLevelToPlayerSize: true, maxBufferLength: 45, maxMaxBufferLength: 120, maxBufferSize: 120 * 1000 * 1000, backBufferLength: 30, maxBufferHole: 0.5, nudgeMaxRetry: 8, manifestLoadingMaxRetry: 4, levelLoadingMaxRetry: 6, fragLoadingMaxRetry: 8, fragLoadingRetryDelay: 500, fragLoadingMaxRetryTimeout: 8000, abrEwmaDefaultEstimate: 1_500_000, abrBandWidthUpFactor: 0.6 });
        let mediaRetry = 0, netRetry = 0;
        h.on(Hls.Events.ERROR, (_e: unknown, d: any) => {
          if (!d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetry++ < 3) return h.recoverMediaError();
          if (d.type === Hls.ErrorTypes.NETWORK_ERROR && netRetry++ < 3) return h.startLoad(el.currentTime);
          failRef.current(el.currentTime || startAt);
        });
        h.on(Hls.Events.MANIFEST_PARSED, () => {
          if (prefsRef.current.dataSaver) { const cap = h.levels.reduce((b: number, l: any, i: number) => (l.height && l.height <= 720 && (b < 0 || l.height > (h.levels[b]?.height ?? 0)) ? i : b), -1); if (cap >= 0) h.autoLevelCapping = cap; }
          setLevels(h.levels.map((l: any, i: number) => ({ id: i, label: l.height ? `${l.height}p` : `${Math.round((l.bitrate || 0) / 1000)}k` })).reverse());
          void el.play().catch(() => {});
        });
        h.loadSource(source.src); h.attachMedia(el); hlsRef.current = h;
      });
    }
    return () => {
      alive = false; window.clearTimeout(stall); window.clearTimeout(freeze);
      el.removeEventListener("waiting", onWait); el.removeEventListener("playing", onFlow); el.removeEventListener("timeupdate", onFlow);
      el.removeEventListener("loadedmetadata", resume); el.removeEventListener("canplay", onPlay);
      hlsRef.current?.destroy(); hlsRef.current = null; el.removeAttribute("src"); el.load();
    };
  }, [source, startAt]);

  // Custom-rendered subtitles (so font and size follow the user's choice, also in emulated fullscreen).
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const tracks = Array.from(el.textTracks);
    tracks.forEach((t, i) => { t.mode = i === subIdx ? "hidden" : "disabled"; });
    const t = tracks[subIdx];
    if (!t) { setCue(""); return; }
    const on = () => setCue(Array.from(t.activeCues ?? []).map((c: any) => c.text).join("\n").replace(/<[^>]+>/g, ""));
    t.addEventListener("cuechange", on);
    return () => t.removeEventListener("cuechange", on);
  }, [subIdx, source]);

  // iOS: block QuickTime fullscreen and switch to the emulated one.
  useEffect(() => {
    const el = v.current as any;
    if (!el) return;
    const on = () => { try { el.webkitExitFullscreen?.(); } catch {} setFs(true); };
    el.addEventListener("webkitbeginfullscreen", on);
    return () => el.removeEventListener("webkitbeginfullscreen", on);
  }, []);
  useEffect(() => {
    if (!fs) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [fs]);
  useEffect(() => () => { window.clearTimeout(hideT.current); window.clearTimeout(hudT.current); }, []);
  useEffect(() => { if (!playing) { setUi(true); window.clearTimeout(hideT.current); } else poke(); }, [playing, poke]);

  const toggleFs = async () => {
    const next = !fs;
    setFs(next);
    const o = (screen as any).orientation;
    try {
      if (next) { const host = (box.current?.closest(".ax-stage") as HTMLElement | null) ?? box.current; if (host?.requestFullscreen && !document.fullscreenElement) await host.requestFullscreen().catch(() => {}); await o?.lock?.("landscape"); }
      else { o?.unlock?.(); if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); }
    } catch { /* orientation lock not allowed here */ }
    poke();
  };
  useEffect(() => {
    const on = () => { if (!document.fullscreenElement) { setFs(false); fsCarry = 0; } };
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const toggle = () => { const el = v.current; if (!el) return; if (el.paused) void el.play().catch(() => {}); else el.pause(); poke(); };
  const seekBy = (s: number, hud = true) => { const el = v.current; if (!el) return; el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + s)); if (hud) flash(s > 0 ? `+${s} s` : `${s} s`); };
  const setSpeed = (r: number) => { if (v.current) { cancelAnimationFrame(ramp.current); v.current.playbackRate = r; } setRate(r); };
  const setVolume = (x: number) => { const n = Math.max(0, Math.min(1, x)); if (v.current) { v.current.volume = n; v.current.muted = n === 0; } setVol(n); };
  const toggleMute = () => { const el = v.current; if (!el) return; el.muted = !el.muted; setMuted(el.muted); poke(); };
  const pip = async () => {
    const el = v.current as any; if (!el) return;
    try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else if (el.requestPictureInPicture) await el.requestPictureInPicture(); else el.webkitSetPresentationMode?.("picture-in-picture"); } catch { flash("PiP no disponible"); }
  };
  const snap = () => {
    const el = v.current; if (!el || !el.videoWidth) return;
    try {
      const c = document.createElement("canvas"); c.width = el.videoWidth; c.height = el.videoHeight;
      c.getContext("2d")!.drawImage(el, 0, 0);
      c.toBlob((b) => { if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `captura-${Math.floor(el.currentTime)}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); flash("Captura guardada"); });
    } catch { flash("Captura no disponible"); }
  };
  const pickLevel = (id: number) => { if (hlsRef.current) hlsRef.current.currentLevel = id; setLevel(id); };

  // Gesture layer: tap toggles UI, double tap seeks ±10 s (more taps keep adding), long press = smooth 2x,
  // vertical swipe on sides = brightness / volume, horizontal drag on the lower half = free seek.
  type G = { id: number; x: number; y: number; w: number; h: number; t: number; mode: null | "hold" | "bright" | "vol" | "seek" | "dead"; base: number; timer: number; prevRate: number };
  const g = useRef<G | null>(null);
  const seekTarget = useRef<number | null>(null);
  const lastTap = useRef<{ t: number; side: number; timer: number }>({ t: 0, side: 0, timer: 0 });
  const streak = useRef<{ side: number; total: number; until: number }>({ side: 0, total: 0, until: 0 });
  const quietUntil = useRef(0);
  const ramp = useRef(0);
  const [holding, setHolding] = useState(false);
  const [fx, setFx] = useState<{ side: number; total: number; key: number } | null>(null);
  const fxT = useRef(0);
  // Eases playbackRate instead of jumping, so audio and picture do not stutter when 2x starts or ends.
  // One single rate change (no per-frame ramp): each playbackRate write makes the decoder resync, which caused the jerk.
  const rampRate = (to: number, _ms = 0) => {
    const el = v.current; if (!el) return;
    cancelAnimationFrame(ramp.current);
    if (el.playbackRate !== to) el.playbackRate = to;
  };
  useEffect(() => () => { cancelAnimationFrame(ramp.current); window.clearTimeout(fxT.current); }, []);
  const local = (e: RPE<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!rot) return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    return { x: e.clientY - r.top, y: r.right - e.clientX, w: r.height, h: r.width };
  };
  const holdRef = useRef(false);
  const endHold = (s: G) => { rampRate(s.prevRate); window.setTimeout(() => { holdRef.current = false; }, 400); requestAnimationFrame(() => setHolding(false)); };
  const onDown = (e: RPE<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // A second finger cancels whatever the first one was doing instead of being read as a new tap.
    if (g.current) { const s = g.current; window.clearTimeout(s.timer); if (s.mode === "hold") endHold(s); s.mode = "dead"; return; }
    const p = local(e);
    const st: G = { id: e.pointerId, x: p.x, y: p.y, w: p.w, h: p.h, t: Date.now(), mode: null, base: 0, timer: 0, prevRate: rate };
    st.timer = window.setTimeout(() => {
      if (!g.current || g.current.mode || !v.current || v.current.paused) return;
      g.current.mode = "hold"; holdRef.current = true; rampRate(2);
      requestAnimationFrame(() => { setHolding(true); setHud(null); setUi(false); });
    }, 420);
    g.current = st;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  };
  const onMove = (e: RPE<HTMLDivElement>) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId || s.mode === "hold" || s.mode === "dead") return;
    const p = local(e);
    const dy = p.y - s.y, dx = p.x - s.x;
    // Any real movement before the hold fires means the finger is not "holding".
    if (!s.mode && Math.hypot(dx, dy) > 10) window.clearTimeout(s.timer);
    if (!s.mode && s.y > s.h * 0.55 && Math.abs(dx) >= 18 && Math.abs(dx) > Math.abs(dy) * 1.4 && v.current?.duration) {
      s.mode = "seek"; s.base = v.current.currentTime; s.x = p.x;
    }
    if (s.mode === "seek") {
      const d = v.current?.duration || 0;
      const span = Math.min(d, 360);
      const t = Math.max(0, Math.min(d, s.base + ((p.x - s.x) / s.w) * span));
      seekTarget.current = t;
      const diff = t - s.base;
      setHud(`${fmt(t)}  ${diff >= 0 ? "+" : "-"}${fmt(Math.abs(diff))}`);
      return;
    }
    if (!s.mode) {
      if (Math.abs(dy) < 18 || Math.abs(dy) < Math.abs(dx) * 1.4) return;
      if (s.x < s.w * 0.35) { s.mode = "bright"; s.base = bright; }
      else if (s.x > s.w * 0.65) { s.mode = "vol"; s.base = v.current?.volume ?? vol; }
      else { s.mode = "dead"; return; }
      s.y = p.y;
    }
    const delta = -(p.y - s.y) / (s.h * 0.8);
    if (s.mode === "bright") { const b = Math.max(0.2, Math.min(1.5, s.base + delta)); setBright(b); setHud(`Brillo ${Math.round(b * 100)}%`); }
    else { const n = Math.max(0, Math.min(1, s.base + delta)); setVolume(n); setHud(`Volumen ${Math.round(n * 100)}%`); }
  };
  const showFx = (side: number, total: number) => {
    setFx({ side, total, key: Date.now() }); window.clearTimeout(fxT.current);
    fxT.current = window.setTimeout(() => setFx(null), 650);
  };
  const onUp = (e: RPE<HTMLDivElement>) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    g.current = null;
    window.clearTimeout(s.timer);
    const hideHud = (ms: number) => { window.clearTimeout(hudT.current); hudT.current = window.setTimeout(() => setHud(null), ms); };
    if (s.mode) quietUntil.current = Date.now() + 220;
    if (s.mode === "seek") { if (v.current && seekTarget.current != null) v.current.currentTime = seekTarget.current; seekTarget.current = null; hideHud(500); return; }
    if (s.mode === "hold") { endHold(s); return; }
    if (s.mode === "dead") return;
    if (s.mode) { hideHud(600); return; }
    const now = Date.now();
    if (now < quietUntil.current || now - s.t > 400 || e.type === "pointercancel") return;
    const side = s.x < s.w * 0.38 ? -1 : s.x > s.w * 0.62 ? 1 : 0;
    // Already in a double-tap streak on this side: every extra tap adds 10 s more.
    const st = streak.current;
    if (side && st.side === side && now < st.until) {
      st.total += 10; st.until = now + 700; seekBy(side * 10, false); showFx(side, st.total); return;
    }
    const lt = lastTap.current;
    if (side && lt.side === side && now - lt.t < 300) {
      window.clearTimeout(lt.timer); lastTap.current = { t: 0, side: 0, timer: 0 };
      streak.current = { side, total: 10, until: now + 700 }; seekBy(side * 10, false); showFx(side, 10);
      try { navigator.vibrate?.(8); } catch {}
      return;
    }
    window.clearTimeout(lt.timer);
    streak.current = { side: 0, total: 0, until: 0 };
    // Side taps wait briefly in case a second tap follows; centre taps react at once.
    lastTap.current = { t: now, side, timer: window.setTimeout(() => {
      setUi((u) => { if (u) { window.clearTimeout(hideT.current); return v.current?.paused ? true : false; } poke(); return true; });
    }, side ? 300 : 0) };
  };

  // Desktop keyboard: space/k play, arrows ±10 s, f fullscreen, m mute.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === " " || k === "k") { e.preventDefault(); toggle(); }
      else if (k === "arrowright" || k === "l") { e.preventDefault(); seekBy(10); poke(); }
      else if (k === "arrowleft" || k === "j") { e.preventDefault(); seekBy(-10); poke(); }
      else if (k === "f") void toggleFs();
      else if (k === "m") toggleMute();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  // Smooth progress bar: paint position every frame without re-rendering the whole player.
  const barRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const loop = () => { const el = v.current, b = barRef.current; if (el && b && el.duration) b.style.setProperty("--p", `${(el.currentTime / el.duration) * 100}%`); id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [playing]);

  // Sleep timer: pause at a wall-clock moment (or at episode end, handled in onEnded).
  useEffect(() => {
    if (typeof sleepAt !== "number") return;
    const t = window.setTimeout(() => { v.current?.pause(); setSleepAt(null); flash("Temporizador: pausado"); }, Math.max(0, sleepAt - Date.now()));
    return () => window.clearTimeout(t);
  }, [sleepAt, flash]);
  // Auto-next countdown after the episode ends.
  const nextRef = useRef(props.onNext); nextRef.current = props.onNext;
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) { setCountdown(null); nextRef.current?.(); return; }
    const t = window.setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [countdown]);
  const skipped = useRef(false);
  useEffect(() => { skipped.current = false; }, [source?.src]);
  useEffect(() => {
    const sk = props.skip;
    if (!prefs.autoSkip || !sk || skipped.current || !v.current) return;
    if (cur >= sk.start && cur < sk.end - 1) { skipped.current = true; v.current.currentTime = Math.min(dur || sk.end, sk.end); flash("Intro saltada"); }
  }, [cur, prefs.autoSkip, props.skip, dur, flash]);
  const handleEnded = () => {
    if (sleepAt === "end") { setSleepAt(null); flash("Temporizador: fin del episodio"); return; }
    if (props.onNext && prefs.autoNext) { setCountdown(5); return; }
    onEnded();
  };
  const sleepLabel = sleepAt === null ? "No" : sleepAt === "end" ? "Fin del episodio" : `${Math.max(1, Math.round((sleepAt - Date.now()) / 60000))} min`;
  const subs = source?.subtitles ?? [];
  const langs = [...new Set(servers.map((s) => s.lang))];
  const font = SUB_FONTS.find((f) => f.id === prefs.subFont) ?? SUB_FONTS[0]!;
  const pct = dur ? (cur / dur) * 100 : 0;

  return (
    <div ref={box} className="zen" data-fs={fs} data-rot={rot} data-locked={locked} data-ui={!locked && !holding && (ui || sheet || !playing)} onContextMenu={(e) => e.preventDefault()}>
      <video
        ref={v} className="zen-video" data-fit={prefs.fit} poster={poster || undefined} playsInline preload="auto"
        controlsList="nofullscreen nodownload noremoteplayback" x-webkit-airplay="deny" crossOrigin="anonymous"
        style={{ filter: bright !== 1 ? `brightness(${bright})` : undefined }}
        onVolumeChange={(e) => setMuted(e.currentTarget.muted)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onWaiting={() => { if (!holdRef.current) setWaiting(true); }} onPlaying={() => setWaiting(false)} onCanPlay={() => setWaiting(false)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
        onError={() => source && failRef.current(v.current?.currentTime || startAt)}
        onEnded={handleEnded}
        onTimeUpdate={(e) => {
          const el = e.currentTarget; setCur(el.currentTime);
          if (el.duration && el.duration - el.currentTime < 180 && !nearSent.current) { nearSent.current = true; onNearEnd(); }
          if (Math.abs(el.currentTime - lastSave.current) >= 10) { lastSave.current = el.currentTime; onProgress(el.currentTime, el.duration || 0); }
        }}
      >
        {subs.map((s) => <track key={s.src} kind="subtitles" label={s.label} srcLang="es" src={s.src} />)}
      </video>

      {cue && (
        <div className="zen-cue" data-size={prefs.subSize} data-font={font.id} data-color={prefs.subColor} data-bg={prefs.subBg} data-pos={prefs.subPos} style={{ fontFamily: font.css }}>
          {cue.split("\n").map((l, i) => <span key={i}>{l}</span>)}
        </div>
      )}

      {locked ? (
        <div className="zen-lock-layer" onClick={() => flash("Pantalla bloqueada")}>
          <button type="button" className="zen-lock-btn" onClick={(e) => { e.stopPropagation(); setLocked(false); poke(); }}><ILock />Desbloquear</button>
        </div>
      ) : <div className="zen-gest" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />}
      {countdown !== null && (
        <div className="zen-next-card" role="status">
          <span>Siguiente episodio en {countdown}</span>
          <div><button type="button" onClick={() => setCountdown(null)}>Cancelar</button><button type="button" data-on="true" onClick={() => { setCountdown(null); props.onNext?.(); }}>Ver ahora</button></div>
        </div>
      )}

      {(props.errorMsg || (!source && props.loadingMsg)) && (
        <div className="zen-msg">
          {props.errorMsg ? <AlertCircle aria-hidden="true" /> : <Loader2 className="zen-spin" aria-hidden="true" />}
          <p>{props.errorMsg ?? props.loadingMsg}</p>
        </div>
      )}
      {source && waiting && !props.errorMsg && <div className="zen-msg zen-msg-bare"><Loader2 className="zen-spin" aria-hidden="true" /></div>}
      {hud && <div className="zen-hud" role="status">{hud}</div>}
      {holding && <div className="zen-hold" role="status"><span>2x</span><i aria-hidden="true" /><i aria-hidden="true" /></div>}
      {fx && <div key={fx.key} className="zen-fx" data-side={fx.side > 0 ? "r" : "l"} role="status"><b>{fx.side > 0 ? "+" : "-"}{fx.total} s</b></div>}
      {source && props.skip && cur >= props.skip.start && cur < props.skip.end - 1 && (
        <button type="button" className="zen-skip" onClick={() => { const end = props.skip!.end; if (v.current) v.current.currentTime = Math.min(dur || end, end); flash("Intro saltada"); poke(); }}>Saltar intro</button>
      )}

      <div className="zen-top">
        <button type="button" className="zen-ic" aria-label="Imagen en imagen" onClick={pip}><ICine /></button>
        <div className="zen-pill">
          <button type="button" className="zen-btn" aria-label="Bloquear pantalla" onClick={() => { setLocked(true); setUi(false); flash("Pantalla bloqueada"); }}><ILock /></button>
          <button type="button" className="zen-btn" aria-label="Ajustes del reproductor" onClick={() => { setSheet(true); setPage(null); poke(); }}><Gear /></button>
          <button type="button" className="zen-btn" aria-label={muted ? "Activar sonido" : "Silenciar"} onClick={toggleMute}><IVol muted={muted || vol === 0} /></button>
        </div>
      </div>
      {source && !waiting && (
        <button type="button" className="zen-center" aria-label={playing ? "Pausar" : "Reproducir"} onClick={toggle}>
          {playing ? <IPause /> : <IPlay />}
        </button>
      )}
      <div className="zen-bottom">
        <input
          ref={barRef} className="zen-bar" type="range" min={0} max={dur || 0} step={0.1} value={Math.min(cur, dur || 0)} aria-label="Progreso"
          style={{ ["--p" as any]: `${pct}%` }}
          onChange={(e) => { if (v.current) v.current.currentTime = Number(e.target.value); setCur(Number(e.target.value)); poke(); }}
        />
        <div className="zen-row">
          <div className="zen-pill">
            <button type="button" className="zen-btn" aria-label={playing ? "Pausar" : "Reproducir"} onClick={toggle}>{playing ? <IPause /> : <IPlay />}</button>
            {props.onNext && <button type="button" className="zen-btn" aria-label="Siguiente episodio" onClick={props.onNext}><INext /></button>}
          </div>
          <div className="zen-pill zen-hide-xs"><button type="button" className="zen-btn" aria-label={muted ? "Activar sonido" : "Silenciar"} onClick={toggleMute}><IVol muted={muted || vol === 0} /></button></div>
          <div className="zen-pill zen-time">{fmt(cur)} / {fmt(dur)}</div>
          <div className="zen-pill zen-right">
            <button type="button" className="zen-btn zen-hide-xs" aria-label="Retroceder 10 segundos" onClick={() => { seekBy(-10); poke(); }}><IBack /></button>
            <button type="button" className="zen-btn zen-hide-xs" aria-label="Adelantar 10 segundos" onClick={() => { seekBy(10); poke(); }}><IFwd /></button>
            <button type="button" className="zen-btn zen-hide-xs" aria-label="Captura de pantalla" onClick={snap}><ICam /></button>
            <button type="button" className="zen-btn zen-hide-xs" aria-label="Ajustes del reproductor" onClick={() => { setSheet(true); setPage(null); poke(); }}><Gear /></button>
            <button type="button" className="zen-btn" aria-label="Imagen en imagen" onClick={pip}><IPip /></button>
            <button type="button" className="zen-btn" aria-label={fs ? "Salir de pantalla completa" : "Pantalla completa"} onClick={toggleFs}><IFull on={fs} /></button>
          </div>
        </div>
      </div>

      {sheet && (
        <div className="zen-sheet-wrap" onClick={() => setSheet(false)}>
          <div className="zen-sheet" role="dialog" aria-label="Ajustes del reproductor" onClick={(e) => e.stopPropagation()}>
            <div className="zen-sheet-head">
              {page ? <button type="button" className="zen-back" onClick={() => setPage(null)}><ChevronLeft strokeWidth={2.4} />{TITLES[page]}</button> : <strong>Ajustes</strong>}
              <button type="button" className="zen-x" aria-label="Cerrar" onClick={() => setSheet(false)}><X strokeWidth={2.4} /></button>
            </div>
            {!page && (
              <div className="zen-menu">
                <Row label="Subtítulos" value={source?.burned ? "Integrados" : subIdx === -1 ? "No" : subs[subIdx]?.label ?? "No"} onClick={() => setPage("subs")} />
                <Row label="Estilo de letra" value={`${font.label} · ${prefs.subSize === "lg" ? "Grande" : "Mediano"}`} onClick={() => setPage("font")} />
                {langs.length > 0 && <Row label="Audio" value={source?.lang === "dub" ? "Latino" : "Japonés"} onClick={() => setPage("audio")} />}
                <Row label="Calidad" value={level === -1 ? "Auto" : levels.find((l) => l.id === level)?.label ?? "Auto"} onClick={() => setPage("quality")} />
                <Row label="Velocidad" value={rate === 1 ? "Normal" : `${rate}x`} onClick={() => setPage("speed")} />
                <Row label="Servidor" value={servers.find((s) => s.id === source?.id)?.label ?? "—"} onClick={() => setPage("server")} />
              </div>
            )}
            {!page && (
              <div className="zen-menu">
                <Row label="Apariencia de subtítulos" value={`${COLORS[prefs.subColor]} · ${BGS[prefs.subBg]}`} onClick={() => setPage("look")} />
                <Row label="Ajuste de pantalla" value={FITS[prefs.fit]} onClick={() => setPage("view")} />
                <Row label="Temporizador" value={sleepLabel} onClick={() => setPage("sleep")} />
                <Toggle label="Saltar intro automáticamente" on={prefs.autoSkip} onClick={() => setPref("autoSkip", !prefs.autoSkip)} />
                <Toggle label="Siguiente episodio automático" on={prefs.autoNext} onClick={() => setPref("autoNext", !prefs.autoNext)} />
                <Toggle label="Ahorro de datos (máx. 720p)" on={prefs.dataSaver} onClick={() => setPref("dataSaver", !prefs.dataSaver)} />
              </div>
            )}
            {page === "subs" && <div className="zen-menu">
              {source?.burned ? <Choice on>Español · Integrados</Choice> : <>
                {subs.map((s, i) => <Choice key={s.src} on={subIdx === i} onClick={() => { setSubIdx(i); setPage(null); }}>{s.label}</Choice>)}
                <Choice on={subIdx === -1} onClick={() => { setSubIdx(-1); setPage(null); }}>Desactivados</Choice>
              </>}
            </div>}
            {page === "font" && <>
              <div className="zen-seg">
                <button type="button" data-on={prefs.subSize === "md"} onClick={() => setPref("subSize", "md")}>Mediano</button>
                <button type="button" data-on={prefs.subSize === "lg"} onClick={() => setPref("subSize", "lg")}>Grande</button>
              </div>
              <div className="zen-fonts">
                {SUB_FONTS.map((f) => <button type="button" key={f.id} className="zen-font" data-on={font.id === f.id} onClick={() => setPref("subFont", f.id)}><span style={{ fontFamily: f.css }}>Aa</span><small>{f.label}</small></button>)}
              </div>
            </>}
            {page === "audio" && <div className="zen-menu">
              {langs.map((l) => <Choice key={l} on={source?.lang === l} onClick={() => { const s = servers.find((x) => x.lang === l); if (s && source?.lang !== l) props.onPickServer(s.id); setPage(null); }}>{l === "dub" ? "Doblaje latino" : "Japonés subtitulado"}</Choice>)}
            </div>}
            {page === "quality" && <div className="zen-menu">
              <Choice on={level === -1} onClick={() => { pickLevel(-1); setPage(null); }}>Auto</Choice>
              {levels.map((l) => <Choice key={l.id} on={level === l.id} onClick={() => { pickLevel(l.id); setPage(null); }}>{l.label}</Choice>)}
            </div>}
            {page === "speed" && <div className="zen-seg zen-seg-wrap">
              {SPEEDS.map((r) => <button type="button" key={r} data-on={rate === r} onClick={() => setSpeed(r)}>{r === 1 ? "1x" : `${r}x`}</button>)}
            </div>}
            {page === "look" && <>
              <p className="zen-sub-h">Color</p>
              <div className="zen-seg">{(Object.keys(COLORS) as (keyof typeof COLORS)[]).map((k) => <button type="button" key={k} data-on={prefs.subColor === k} onClick={() => setPref("subColor", k)}>{COLORS[k]}</button>)}</div>
              <p className="zen-sub-h">Fondo</p>
              <div className="zen-seg">{(Object.keys(BGS) as (keyof typeof BGS)[]).map((k) => <button type="button" key={k} data-on={prefs.subBg === k} onClick={() => setPref("subBg", k)}>{BGS[k]}</button>)}</div>
              <p className="zen-sub-h">Posición</p>
              <div className="zen-seg"><button type="button" data-on={prefs.subPos === "low"} onClick={() => setPref("subPos", "low")}>Abajo</button><button type="button" data-on={prefs.subPos === "high"} onClick={() => setPref("subPos", "high")}>Más arriba</button></div>
            </>}
            {page === "view" && <div className="zen-menu">
              {(Object.keys(FITS) as (keyof typeof FITS)[]).map((k) => <Choice key={k} on={prefs.fit === k} onClick={() => { setPref("fit", k); setPage(null); }}>{FITS[k]}</Choice>)}
            </div>}
            {page === "sleep" && <div className="zen-menu">
              <Choice on={sleepAt === null} onClick={() => { setSleepAt(null); setPage(null); }}>Desactivado</Choice>
              {[15, 30, 45, 60].map((m) => <Choice key={m} onClick={() => { setSleepAt(Date.now() + m * 60000); flash(`Pausa en ${m} min`); setPage(null); }}>{m} minutos</Choice>)}
              <Choice on={sleepAt === "end"} onClick={() => { setSleepAt("end"); setPage(null); }}>Al terminar el episodio</Choice>
            </div>}
            {page === "server" && <div className="zen-menu">
              {servers.map((s) => <Choice key={s.id} on={source?.id === s.id} onClick={() => { props.onPickServer(s.id); setSheet(false); }}>{s.label}{s.pending ? " …" : ""}</Choice>)}
            </div>}
          </div>
        </div>
      )}
    </div>
  );
}

const TITLES = { subs: "Subtítulos", font: "Estilo de letra", audio: "Audio", quality: "Calidad", speed: "Velocidad", server: "Servidor", look: "Apariencia", view: "Ajuste de pantalla", sleep: "Temporizador" } as const;
const COLORS = { white: "Blanco", yellow: "Amarillo", cyan: "Cian", lime: "Lima" } as const;
const BGS = { shadow: "Sombra", outline: "Contorno", box: "Caja" } as const;
const FITS = { contain: "Original (16:9)", cover: "Rellenar pantalla", fill: "Estirar" } as const;
function Toggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return <button type="button" className="zen-row-opt" role="switch" aria-checked={on} onClick={onClick}><span>{label}</span><i className="zen-switch" data-on={on} /></button>;
}
function ILock() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
}
function Row({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return <button type="button" className="zen-row-opt" onClick={onClick}><span>{label}</span><em>{value}</em><ChevronRight strokeWidth={2.4} /></button>;
}
function Choice({ on, onClick, children }: { on?: boolean; onClick?: () => void; children: React.ReactNode }) {
  return <button type="button" className="zen-row-opt" data-on={!!on} aria-pressed={!!on} onClick={onClick}><span>{children}</span><i className="zen-dot" /></button>;
}
