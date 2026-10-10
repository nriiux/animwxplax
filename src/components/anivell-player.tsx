import { useCallback, useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import {
  ChevronLeft, Play, Pause, RotateCcw, RotateCw, PictureInPicture2, Lock, LockOpen,
  Monitor, Gauge, Headphones, MessageSquareText, LayoutGrid, X, Maximize, AlertCircle, Loader2,
} from "@/components/app-icons";

export type Ep = { id: string; season: number | null; chapter: number };
type Track = { id: number; label: string };
type Panel = null | "eps" | "quality" | "speed" | "audio" | "subs";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const POS_KEY = "episode-position";
const RATE_KEY = "player-rate";

function readPos(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(POS_KEY) ?? "{}"); } catch { return {}; }
}
function savePos(id: string, t: number, d: number) {
  try {
    const p = readPos();
    if (d && t > d - 15) delete p[id]; else p[id] = Math.floor(t);
    localStorage.setItem(POS_KEY, JSON.stringify(p));
  } catch { /* storage unavailable */ }
}
const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
  return `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
};

export function AniVellPlayer(props: {
  episodeId: string; src: string; isHls: boolean; poster?: string | undefined; title: string;
  episodes: Ep[]; currentSeason: number | null; autoPlay: boolean;
  onFail: () => void; onNearEnd: () => void; onEnded: () => void;
}) {
  const { episodeId, src, isHls, poster, title, episodes, autoPlay, onFail, onNearEnd, onEnded } = props;
  const navigate = useNavigate();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const v = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<any>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [ui, setUi] = useState(true);
  const [locked, setLocked] = useState(false);
  const [rate, setRate] = useState(1);
  const [holding, setHolding] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [error, setError] = useState(false);
  const [levels, setLevels] = useState<Track[]>([]);
  const [level, setLevel] = useState(-1);
  const [height, setHeight] = useState(0);
  const [audios, setAudios] = useState<Track[]>([]);
  const [audio, setAudio] = useState(0);
  const [subs, setSubs] = useState<Track[]>([]);
  const [sub, setSub] = useState(-1);
  const [season, setSeason] = useState<number | null>(props.currentSeason);
  const hideT = useRef<number>(0);
  const hold = useRef<{ t: number; on: boolean; prev: number; id: number } | null>(null);

  // Source setup / teardown
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    setError(false); setLoading(true); setLevels([]); setAudios([]); setSubs([]); setLevel(-1);
    let cancelled = false;
    if (!isHls) { el.src = src; return () => { el.removeAttribute("src"); el.load(); }; }
    if (el.canPlayType("application/vnd.apple.mpegurl")) { el.src = src; return () => { el.removeAttribute("src"); el.load(); }; }
    void import("hls.js").then(({ default: Hls }) => {
      if (cancelled) return;
      if (!Hls.isSupported()) { setError(true); return; }
      const h = new Hls({ manifestLoadingMaxRetry: 4, levelLoadingMaxRetry: 4, fragLoadingMaxRetry: 6 });
      let mediaRetry = 0;
      h.on(Hls.Events.ERROR, (_e: unknown, d: any) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetry++ < 2) return h.recoverMediaError();
        onFail();
      });
      h.on(Hls.Events.MANIFEST_PARSED, () => {
        setLevels(h.levels.map((l: any, i: number) => ({ id: i, label: l.height ? `${l.height}p` : `${Math.round((l.bitrate || 0) / 1000)}k` })));
      });
      h.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        setAudios(h.audioTracks.map((a: any, i: number) => ({ id: i, label: a.name || a.lang || `Audio ${i + 1}` })));
        setAudio(h.audioTrack);
      });
      h.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
        setSubs(h.subtitleTracks.map((s: any, i: number) => ({ id: i, label: s.name || s.lang || `Sub ${i + 1}` })));
        setSub(h.subtitleTrack);
      });
      h.loadSource(src);
      h.attachMedia(el);
      hlsRef.current = h;
    });
    return () => { cancelled = true; hlsRef.current?.destroy(); hlsRef.current = null; };
  }, [src, isHls, onFail]);

  // Save position on leave
  useEffect(() => () => { const el = v.current; if (el) savePos(episodeId, el.currentTime, el.duration); }, [episodeId]);
  useEffect(() => setSeason(props.currentSeason), [props.currentSeason]);

  const poke = useCallback(() => {
    setUi(true);
    window.clearTimeout(hideT.current);
    hideT.current = window.setTimeout(() => { if (v.current && !v.current.paused) setUi(false); }, 3200);
  }, []);
  useEffect(() => { if (!playing) { setUi(true); window.clearTimeout(hideT.current); } else poke(); }, [playing, poke]);
  useEffect(() => () => window.clearTimeout(hideT.current), []);

  const toggle = () => { const el = v.current; if (!el) return; if (el.paused) void el.play().catch(() => {}); else el.pause(); poke(); };
  const skip = (s: number) => { const el = v.current; if (!el) return; el.currentTime = Math.max(0, Math.min((el.duration || 0), el.currentTime + s)); poke(); };
  const setSpeed = (r: number) => { if (v.current) v.current.playbackRate = r; setRate(r); try { localStorage.setItem(RATE_KEY, String(r)); } catch {} setPanel(null); };

  // Hold-to-2x on the gesture layer
  const onDown = (e: RPE<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || panel) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const id = window.setTimeout(() => {
      const el = v.current;
      if (!el || el.paused || locked || !hold.current) return;
      hold.current.on = true; hold.current.prev = el.playbackRate;
      el.playbackRate = 2; setHolding(true);
    }, 420);
    hold.current = { t: Date.now(), on: false, prev: 1, id };
  };
  const onUp = (cancel: boolean) => {
    const h = hold.current;
    if (!h) return;
    hold.current = null;
    window.clearTimeout(h.id);
    if (h.on) { if (v.current) v.current.playbackRate = h.prev; setHolding(false); return; }
    if (cancel) return;
    if (locked) { setUi((x) => !x); return; }
    if (ui && playing) { setUi(false); window.clearTimeout(hideT.current); } else poke();
  };

  const pip = async () => {
    const el = v.current as any;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (el?.requestPictureInPicture) await el.requestPictureInPicture();
      else el?.webkitSetPresentationMode?.(el.webkitPresentationMode === "picture-in-picture" ? "inline" : "picture-in-picture");
    } catch { /* not allowed */ }
  };
  const fullscreen = () => {
    const b = box.current as any, el = v.current as any;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (b?.requestFullscreen) void b.requestFullscreen().catch(() => el?.webkitEnterFullscreen?.());
    else el?.webkitEnterFullscreen?.();
  };
  const canPip = typeof document !== "undefined" && (("pictureInPictureEnabled" in document && document.pictureInPictureEnabled) || "webkitSetPresentationMode" in HTMLVideoElement.prototype);

  const nativeSubs = () => {
    const el = v.current; if (!el || hlsRef.current) return;
    const list = Array.from(el.textTracks).filter((t) => t.kind === "subtitles" || t.kind === "captions");
    setSubs(list.map((t, i) => ({ id: i, label: t.label || t.language || `Sub ${i + 1}` })));
    setSub(list.findIndex((t) => t.mode === "showing"));
  };
  const pickSub = (i: number) => {
    if (hlsRef.current) hlsRef.current.subtitleTrack = i;
    else { const list = Array.from(v.current?.textTracks ?? []).filter((t) => t.kind === "subtitles" || t.kind === "captions"); list.forEach((t, j) => (t.mode = j === i ? "showing" : "disabled")); }
    setSub(i); setPanel(null);
  };

  const seasons = [...new Set(episodes.map((e) => e.season ?? 1))].sort((a, b) => a - b);
  const shownSeason = season ?? 1;
  const seasonEps = episodes.filter((e) => (e.season ?? 1) === shownSeason);
  const qLabel = level >= 0 ? levels[level]?.label : height ? `${height}p` : "Auto";

  const show = ui || !playing || !!panel;
  return (
    <div ref={box} className="avp" data-ui={show && !locked} data-locked={locked} onContextMenu={(e) => e.preventDefault()}>
      <video
        ref={v}
        poster={poster}
        playsInline
        autoPlay={autoPlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onWaiting={() => setLoading(true)}
        onPlaying={() => setLoading(false)}
        onCanPlay={() => setLoading(false)}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          setDur(el.duration); setHeight(el.videoHeight);
          const r = Number(localStorage.getItem(RATE_KEY)) || 1; el.playbackRate = r; setRate(r);
          const p = readPos()[episodeId];
          if (p && p > 5 && p < el.duration - 15) el.currentTime = p;
          nativeSubs();
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget; const t = el.currentTime, d = el.duration;
          setCur(t);
          if (d && t / d > 0.9) onNearEnd();
          if (Math.floor(t) % 5 === 0) savePos(episodeId, t, d);
        }}
        onDurationChange={(e) => setDur(e.currentTarget.duration)}
        onEnded={() => { savePos(episodeId, 0, 1); onEnded(); }}
        onError={onFail}
      />
      <div className="avp-shade" />
      <div
        className="avp-gesture"
        onPointerDown={onDown}
        onPointerUp={() => onUp(false)}
        onPointerCancel={() => onUp(true)}
        onLostPointerCapture={() => hold.current?.on && onUp(true)}
      />

      {holding && <div className="avp-2x"><span>2x</span><i /><i /></div>}
      {loading && !error && <div className="avp-spin"><Loader2 aria-hidden="true" /></div>}
      {error && (
        <div className="avp-error"><AlertCircle aria-hidden="true" /><p>Este video no se puede reproducir aquí.</p><button onClick={onFail}>Probar otro servidor</button></div>
      )}

      <div className="avp-top">
        <button aria-label="Atrás" onClick={() => router.history.back()}><ChevronLeft /></button>
        <h2>{title}</h2>
        {canPip && <button aria-label="Picture in Picture" onClick={pip}><PictureInPicture2 /></button>}
        <button aria-label={locked ? "Desbloquear" : "Bloquear"} className="avp-lock" onClick={() => { setLocked((l) => !l); poke(); }}>{locked ? <Lock /> : <LockOpen />}</button>
      </div>

      <div className="avp-center">
        <button aria-label="-10s" onClick={() => skip(-10)}><RotateCcw /><b>10</b></button>
        <button aria-label={playing ? "Pausa" : "Reproducir"} className="avp-play" onClick={toggle}>{playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</button>
        <button aria-label="+10s" onClick={() => skip(10)}><RotateCw /><b>10</b></button>
      </div>

      <div className="avp-bottom">
        <div className="avp-times"><span>{fmt(cur)}</span><span>{fmt(dur)}</span></div>
        <input
          className="avp-seek" type="range" min={0} max={dur || 0} step={0.1} value={Math.min(cur, dur || 0)}
          style={{ ["--p" as string]: `${dur ? (cur / dur) * 100 : 0}%` }}
          onChange={(e) => { const t = Number(e.target.value); if (v.current) v.current.currentTime = t; setCur(t); poke(); }}
          aria-label="Progreso"
        />
        <div className="avp-opts">
          <button disabled={levels.length < 2} onClick={() => setPanel("quality")}><Monitor />{qLabel}</button>
          <button onClick={() => setPanel("speed")}><Gauge />{rate}x</button>
          <button disabled={audios.length < 2} onClick={() => setPanel("audio")}><Headphones />Audio</button>
          <button disabled={subs.length === 0} onClick={() => setPanel("subs")}><MessageSquareText />Subtítulos</button>
          <button disabled={episodes.length < 2} onClick={() => setPanel("eps")}><LayoutGrid />Episodios</button>
          <button aria-label="Pantalla completa" onClick={fullscreen}><Maximize /></button>
        </div>
      </div>

      {panel && <div className="avp-scrim" onClick={() => setPanel(null)} />}
      <div className="avp-sheet" data-open={!!panel} role="dialog" aria-hidden={!panel}>
        <header>
          <h3>{panel === "eps" ? "Episodios" : panel === "quality" ? "Calidad" : panel === "speed" ? "Velocidad" : panel === "audio" ? "Audio" : "Subtítulos"}</h3>
          <button aria-label="Cerrar" onClick={() => setPanel(null)}><X /></button>
        </header>
        {panel === "eps" && (
          <>
            {seasons.length > 1 && (
              <div className="avp-seasons">{seasons.map((s) => <button key={s} data-active={s === shownSeason} onClick={() => setSeason(s)}>T{s}</button>)}</div>
            )}
            <div className="avp-grid">
              {seasonEps.map((e) => (
                <button key={e.id} data-active={e.id === episodeId} onClick={() => { setPanel(null); if (e.id !== episodeId) navigate({ to: "/ver/$id", params: { id: e.id } }); }}>{e.chapter}</button>
              ))}
            </div>
          </>
        )}
        {panel === "quality" && (
          <div className="avp-list">
            <button data-active={level === -1} onClick={() => { if (hlsRef.current) hlsRef.current.currentLevel = -1; setLevel(-1); setPanel(null); }}>Auto</button>
            {levels.map((l) => <button key={l.id} data-active={level === l.id} onClick={() => { hlsRef.current.currentLevel = l.id; setLevel(l.id); setPanel(null); }}>{l.label}</button>)}
          </div>
        )}
        {panel === "speed" && <div className="avp-list">{SPEEDS.map((s) => <button key={s} data-active={rate === s} onClick={() => setSpeed(s)}>{s}x</button>)}</div>}
        {panel === "audio" && <div className="avp-list">{audios.map((a) => <button key={a.id} data-active={audio === a.id} onClick={() => { hlsRef.current.audioTrack = a.id; setAudio(a.id); setPanel(null); }}>{a.label}</button>)}</div>}
        {panel === "subs" && (
          <div className="avp-list">
            <button data-active={sub === -1} onClick={() => pickSub(-1)}>Desactivados</button>
            {subs.map((s) => <button key={s.id} data-active={sub === s.id} onClick={() => pickSub(s.id)}>{s.label}</button>)}
          </div>
        )}
      </div>
    </div>
  );
}

/** Minimal episodes sheet for embedded (iframe) sources, whose inner controls we can't replace. */
export function EpisodeGridSheet({ episodes, currentId, currentSeason, onClose }: { episodes: Ep[]; currentId: string; currentSeason: number | null; onClose: () => void }) {
  const navigate = useNavigate();
  const [season, setSeason] = useState(currentSeason ?? 1);
  const seasons = [...new Set(episodes.map((e) => e.season ?? 1))].sort((a, b) => a - b);
  return (
    <div className="avp-float">
      <div className="avp-scrim" onClick={onClose} />
      <div className="avp-sheet" data-open="true" role="dialog">
        <header><h3>Episodios</h3><button aria-label="Cerrar" onClick={onClose}><X /></button></header>
        {seasons.length > 1 && <div className="avp-seasons">{seasons.map((s) => <button key={s} data-active={s === season} onClick={() => setSeason(s)}>T{s}</button>)}</div>}
        <div className="avp-grid">
          {episodes.filter((e) => (e.season ?? 1) === season).map((e) => (
            <button key={e.id} data-active={e.id === currentId} onClick={() => { onClose(); if (e.id !== currentId) navigate({ to: "/ver/$id", params: { id: e.id } }); }}>{e.chapter}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
