import { useCallback, useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import { Play, Pause, Maximize, X, Loader2, AlertCircle } from "@/components/app-icons";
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

export function ZenPlayer(props: {
  source: ZenSource | null; servers: ZenServer[]; poster?: string; loadingMsg?: string | null; errorMsg?: string | null;
  startAt?: number;
  onPickServer: (id: string) => void;
  /** Source failed or stalled: parent decides the backup; receives the exact second to resume from. */
  onFail: (at: number) => void;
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
  const [fs, setFs] = useState(false);
  const [rate, setRate] = useState(1);
  const [vol, setVol] = useState(1);
  const [bright, setBright] = useState(1);
  const [hud, setHud] = useState<string | null>(null);
  const [levels, setLevels] = useState<{ id: number; label: string }[]>([]);
  const [level, setLevel] = useState(-1);
  const [subIdx, setSubIdx] = useState(0);
  const [cue, setCue] = useState("");
  const hideT = useRef(0), hudT = useRef(0);
  const nearSent = useRef(false), lastSave = useRef(0);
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
    const stall = window.setTimeout(() => { if (alive && !started) failRef.current(el.currentTime || startAt); }, 20_000);
    if (source.type === "mp4" || el.canPlayType("application/vnd.apple.mpegurl")) {
      el.src = source.src;
      void el.play().catch(() => {});
    } else {
      void import("hls.js").then(({ default: Hls }) => {
        if (!alive) return;
        if (!Hls.isSupported()) { failRef.current(startAt); return; }
        const h = new Hls({ startFragPrefetch: true, capLevelToPlayerSize: true, maxBufferLength: 12, maxMaxBufferLength: 40, backBufferLength: 30, manifestLoadingMaxRetry: 3, fragLoadingMaxRetry: 4 });
        let mediaRetry = 0;
        h.on(Hls.Events.ERROR, (_e: unknown, d: any) => {
          if (!d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetry++ < 2) return h.recoverMediaError();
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
      alive = false; window.clearTimeout(stall);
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
      if (next) { if (box.current?.requestFullscreen && !document.fullscreenElement) await box.current.requestFullscreen().catch(() => {}); await o?.lock?.("landscape"); }
      else { o?.unlock?.(); if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); }
    } catch { /* orientation lock not allowed here */ }
    poke();
  };
  useEffect(() => {
    const on = () => { if (!document.fullscreenElement) setFs(false); };
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const toggle = () => { const el = v.current; if (!el) return; if (el.paused) void el.play().catch(() => {}); else el.pause(); poke(); };
  const seekBy = (s: number) => { const el = v.current; if (!el) return; el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + s)); flash(s > 0 ? `+${s} s` : `${s} s`); };
  const setSpeed = (r: number) => { if (v.current) v.current.playbackRate = r; setRate(r); };
  const setVolume = (x: number) => { const n = Math.max(0, Math.min(1, x)); if (v.current) { v.current.volume = n; v.current.muted = n === 0; } setVol(n); };
  const pickLevel = (id: number) => { if (hlsRef.current) hlsRef.current.currentLevel = id; setLevel(id); };

  // Gesture layer: tap toggles UI, double tap seeks ±10 s, long press = 2x, vertical swipe on sides = brightness / volume.
  const g = useRef<{ x: number; y: number; w: number; h: number; t: number; mode: null | "hold" | "bright" | "vol"; base: number; timer: number; prevRate: number } | null>(null);
  const lastTap = useRef<{ t: number; side: number; timer: number }>({ t: 0, side: 0, timer: 0 });
  const onDown = (e: RPE<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const st = { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height, t: Date.now(), mode: null as any, base: 0, timer: 0, prevRate: v.current?.playbackRate ?? 1 };
    st.timer = window.setTimeout(() => {
      if (!g.current || g.current.mode || !v.current || v.current.paused) return;
      g.current.mode = "hold"; v.current.playbackRate = 2; setHud("Velocidad 2x");
    }, 450);
    g.current = st;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  };
  const onMove = (e: RPE<HTMLDivElement>) => {
    const s = g.current;
    if (!s || s.mode === "hold") return;
    const r = e.currentTarget.getBoundingClientRect();
    const dy = e.clientY - r.top - s.y, dx = e.clientX - r.left - s.x;
    if (!s.mode) {
      if (Math.abs(dy) < 14 || Math.abs(dy) < Math.abs(dx)) return;
      if (s.x < s.w * 0.35) { s.mode = "bright"; s.base = bright; }
      else if (s.x > s.w * 0.65) { s.mode = "vol"; s.base = v.current?.volume ?? vol; }
      else return;
      window.clearTimeout(s.timer);
    }
    const delta = -dy / (s.h * 0.8);
    if (s.mode === "bright") { const b = Math.max(0.2, Math.min(1.5, s.base + delta)); setBright(b); setHud(`Brillo ${Math.round(b * 100)}%`); }
    else { const n = Math.max(0, Math.min(1, s.base + delta)); setVolume(n); setHud(`Volumen ${Math.round(n * 100)}%`); }
  };
  const onUp = () => {
    const s = g.current; g.current = null;
    if (!s) return;
    window.clearTimeout(s.timer);
    if (s.mode === "hold") { if (v.current) v.current.playbackRate = s.prevRate; flash(`Velocidad ${s.prevRate}x`); return; }
    if (s.mode) { window.clearTimeout(hudT.current); hudT.current = window.setTimeout(() => setHud(null), 700); return; }
    if (Date.now() - s.t > 450) return;
    const side = s.x < s.w * 0.4 ? -1 : s.x > s.w * 0.6 ? 1 : 0;
    const lt = lastTap.current, now = Date.now();
    if (side && lt.side === side && now - lt.t < 280) { window.clearTimeout(lt.timer); lastTap.current = { t: 0, side: 0, timer: 0 }; seekBy(side * 10); return; }
    window.clearTimeout(lt.timer);
    lastTap.current = { t: now, side, timer: window.setTimeout(() => { setUi((u) => { if (u) { window.clearTimeout(hideT.current); return v.current?.paused ? true : false; } poke(); return true; }); }, side ? 260 : 0) };
  };

  const subs = source?.subtitles ?? [];
  const langs = [...new Set(servers.map((s) => s.lang))];
  const font = SUB_FONTS.find((f) => f.id === prefs.subFont) ?? SUB_FONTS[0]!;
  const pct = dur ? (cur / dur) * 100 : 0;

  return (
    <div ref={box} className="zen" data-fs={fs} data-ui={ui || sheet || !playing} onContextMenu={(e) => e.preventDefault()}>
      <video
        ref={v} className="zen-video" poster={poster || undefined} playsInline disablePictureInPicture preload="auto"
        controlsList="nofullscreen nodownload noremoteplayback" x-webkit-airplay="deny" crossOrigin="anonymous"
        style={{ filter: bright !== 1 ? `brightness(${bright})` : undefined }}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onWaiting={() => setWaiting(true)} onPlaying={() => setWaiting(false)} onCanPlay={() => setWaiting(false)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
        onError={() => source && failRef.current(v.current?.currentTime || startAt)}
        onEnded={onEnded}
        onTimeUpdate={(e) => {
          const el = e.currentTarget; setCur(el.currentTime);
          if (el.duration && el.duration - el.currentTime < 180 && !nearSent.current) { nearSent.current = true; onNearEnd(); }
          if (Math.abs(el.currentTime - lastSave.current) >= 10) { lastSave.current = el.currentTime; onProgress(el.currentTime, el.duration || 0); }
        }}
      >
        {subs.map((s) => <track key={s.src} kind="subtitles" label={s.label} srcLang="es" src={s.src} />)}
      </video>

      {cue && (
        <div className="zen-cue" data-size={prefs.subSize} data-font={font.id} style={{ fontFamily: font.css }}>
          {cue.split("\n").map((l, i) => <span key={i}>{l}</span>)}
        </div>
      )}

      <div className="zen-gest" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />

      {(props.errorMsg || (!source && props.loadingMsg)) && (
        <div className="zen-msg">
          {props.errorMsg ? <AlertCircle aria-hidden="true" /> : <Loader2 className="zen-spin" aria-hidden="true" />}
          <p>{props.errorMsg ?? props.loadingMsg}</p>
        </div>
      )}
      {source && waiting && !props.errorMsg && <div className="zen-msg zen-msg-bare"><Loader2 className="zen-spin" aria-hidden="true" /></div>}
      {hud && <div className="zen-hud" role="status">{hud}</div>}

      <div className="zen-top">
        <button type="button" className="zen-ic" aria-label="Ajustes del reproductor" onClick={() => { setSheet(true); poke(); }}><Gear /></button>
      </div>
      {source && !waiting && (
        <button type="button" className="zen-center" aria-label={playing ? "Pausar" : "Reproducir"} onClick={toggle}>
          {playing ? <Pause strokeWidth={2.6} /> : <Play strokeWidth={2.2} />}
        </button>
      )}
      <div className="zen-bottom">
        <span className="zen-time">{fmt(cur)}</span>
        <input
          className="zen-bar" type="range" min={0} max={dur || 0} step={0.1} value={Math.min(cur, dur || 0)} aria-label="Progreso"
          style={{ ["--p" as any]: `${pct}%` }}
          onChange={(e) => { if (v.current) v.current.currentTime = Number(e.target.value); setCur(Number(e.target.value)); poke(); }}
        />
        <span className="zen-time">{fmt(dur)}</span>
        <button type="button" className="zen-ic" aria-label={fs ? "Salir de pantalla completa" : "Pantalla completa"} onClick={toggleFs}><Maximize strokeWidth={2.3} /></button>
      </div>

      {sheet && (
        <div className="zen-sheet-wrap" onClick={() => setSheet(false)}>
          <div className="zen-sheet" role="dialog" aria-label="Ajustes del reproductor" onClick={(e) => e.stopPropagation()}>
            <div className="zen-sheet-head">
              <input className="zen-vol" type="range" min={0} max={1} step={0.01} value={vol} aria-label="Volumen" style={{ ["--p" as any]: `${vol * 100}%` }} onChange={(e) => setVolume(Number(e.target.value))} />
              <button type="button" className="zen-ic" aria-label="Cerrar" onClick={() => setSheet(false)}><X strokeWidth={2.4} /></button>
            </div>
            <Group title="Subtítulos">
              {source?.burned ? <Opt on>Español · Integrados</Opt> : <>
                {subs.map((s, i) => <Opt key={s.src} on={subIdx === i} onClick={() => setSubIdx(i)}>{s.label}</Opt>)}
                <Opt on={subIdx === -1} onClick={() => setSubIdx(-1)}>Desactivados</Opt>
              </>}
            </Group>
            <Group title="Tamaño de subtítulos">
              <Opt on={prefs.subSize === "md"} onClick={() => setPref("subSize", "md")}>Mediano</Opt>
              <Opt on={prefs.subSize === "lg"} onClick={() => setPref("subSize", "lg")}>Grande</Opt>
            </Group>
            <Group title="Fuente de subtítulos">
              {SUB_FONTS.map((f) => <Opt key={f.id} on={font.id === f.id} onClick={() => setPref("subFont", f.id)} style={{ fontFamily: f.css }}>{f.label}</Opt>)}
            </Group>
            {langs.length > 0 && (
              <Group title="Audio">
                {langs.map((l) => (
                  <Opt key={l} on={source?.lang === l} onClick={() => { const s = servers.find((x) => x.lang === l); if (s && source?.lang !== l) props.onPickServer(s.id); }}>
                    {l === "dub" ? "Doblaje latino" : "Japonés subtitulado"}
                  </Opt>
                ))}
              </Group>
            )}
            <Group title="Calidad">
              <Opt on={level === -1} onClick={() => pickLevel(-1)}>Auto</Opt>
              {levels.map((l) => <Opt key={l.id} on={level === l.id} onClick={() => pickLevel(l.id)}>{l.label}</Opt>)}
            </Group>
            <Group title="Velocidad">
              {SPEEDS.map((r) => <Opt key={r} on={rate === r} onClick={() => setSpeed(r)}>{r}x</Opt>)}
            </Group>
            <Group title="Servidor">
              {servers.map((s) => <Opt key={s.id} on={source?.id === s.id} onClick={() => { props.onPickServer(s.id); setSheet(false); }}>{s.label}{s.pending ? " ·  …" : ""}</Opt>)}
            </Group>
          </div>
        </div>
      )}
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="zen-group"><h3>{title}</h3><div className="zen-opts">{children}</div></section>;
}
function Opt({ on, onClick, children, style }: { on?: boolean; onClick?: () => void; children: React.ReactNode; style?: React.CSSProperties }) {
  return <button type="button" className="zen-opt" data-on={!!on} aria-pressed={!!on} onClick={onClick} style={style}>{children}</button>;
}
