import { createFileRoute } from "@tanstack/react-router";
import { BatteryLow, Thermometer, Activity, Gauge, Smartphone as Phone2, Wind, X as XIcon, BadgeCheck, Brush, CalendarDays, Cpu, Layers, Rocket, Terminal, User, Check, ChevronRight, Code, Globe, Instagram, Languages, MapPin, Pause, Play, Sparkles, Heart, Smartphone, Moon, Zap, Bell, Shield } from "@/components/app-icons";
import { SetArt } from "@/components/settings-art";
import profileCover from "@/assets/profile-cover-premium.png.asset.json";
import profileAvatar from "@/assets/profile-avatar.mp4.asset.json";
import profileAvatarPoster from "@/assets/profile-avatar-poster.jpg.asset.json";
import profileAudio from "@/assets/profile-audio.mp3.asset.json";
import { Button } from "@/components/ui/button";
import { DeveloperMedia, DeveloperTools } from "@/components/developer-media";
import { useT, LANGUAGES, type TKey } from "@/lib/i18n";
import { ACCENTS } from "@/lib/accents";
import { useEffect, useRef, useState } from "react";
import { ChromeLogo, FlexAddSquare, FlexBell, FlexCheck, FlexClose, FlexHome, FlexShare } from "@/components/flex-icons";
import { disablePush, enablePush, isStandalone, refreshPush } from "@/lib/push";

const TUT: Record<string, { title: string; intro: string; steps: [string, string][]; ok: string; denied: string; unsupported: string }> = {
  es: {
    title: "Agrega AniVell a tu inicio",
    intro: "En iPhone, las notificaciones solo funcionan cuando AniVell está instalada en la pantalla de inicio.",
    steps: [
      ["Toca Compartir", "En Chrome, toca el ícono de compartir junto a la barra de direcciones (arriba a la derecha)."],
      ["Agregar a inicio", "Desliza hacia abajo en el menú y elige «Agregar a pantalla de inicio»."],
      ["Confirma", "Toca «Agregar» en la esquina superior derecha."],
      ["Abre la app", "Abre AniVell desde tu pantalla de inicio, entra a Ajustes y activa las notificaciones."],
    ],
    ok: "Entendido",
    denied: "Las notificaciones están bloqueadas. Actívalas en Ajustes de iOS › Notificaciones › AniVell.",
    unsupported: "Este dispositivo no admite notificaciones. Requiere iOS 16.4 o superior.",
  },
  en: {
    title: "Add AniVell to your Home Screen",
    intro: "On iPhone, notifications only work when AniVell is installed on your Home Screen.",
    steps: [
      ["Tap Share", "In Chrome, tap the share icon next to the address bar (top right)."],
      ["Add to Home Screen", "Scroll down the menu and choose “Add to Home Screen”."],
      ["Confirm", "Tap “Add” in the top-right corner."],
      ["Open the app", "Open AniVell from your Home Screen, go to Settings and turn on notifications."],
    ],
    ok: "Got it",
    denied: "Notifications are blocked. Turn them on in iOS Settings › Notifications › AniVell.",
    unsupported: "This device doesn’t support notifications. iOS 16.4 or later is required.",
  },
};
const STEP_ICONS = [FlexShare, FlexAddSquare, FlexCheck, FlexHome];

function InstallTutorial({ lang, onClose }: { lang: string; onClose: () => void }) {
  const c = TUT[lang] ?? TUT["en"]!;
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);
  return (
    <div className="tut-page" role="dialog" aria-modal="true" aria-label={c.title}>
      <header className="tut-bar">
        <span className="tut-bar-chrome"><ChromeLogo /> Chrome · iOS</span>
        <button className="tut-close" aria-label="Close" onClick={onClose}><FlexClose /></button>
      </header>
      <div className="tut-body">
        <div className="tut-hero">
          <span className="tut-hero-chrome"><ChromeLogo /></span>
          <span className="tut-hero-bell"><FlexBell /></span>
        </div>
        <h3>{c.title}</h3>
        <p className="tut-intro">{c.intro}</p>
        <ol className="tut-steps">
          {c.steps.map(([h, d], i) => {
            const Icon = STEP_ICONS[i]!;
            return (
              <li key={h} style={{ animationDelay: `${120 + i * 90}ms` }}>
                <span className="tut-num">{i + 1}</span>
                <span className="tut-icon"><Icon /></span>
                <span className="tut-copy"><strong>{h}</strong><small>{d}</small></span>
              </li>
            );
          })}
        </ol>
      </div>
      <footer className="tut-foot">
        <button className="tut-ok" onClick={onClose}>{c.ok}</button>
      </footer>
    </div>
  );
}

function PushToggle() {
  const prefs = usePrefs();
  const t = useT();
  const [tut, setTut] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const c = TUT[prefs.lang] ?? TUT["en"]!;
  useEffect(() => {
    if (!prefs.notify) return;
    void refreshPush(prefs.lang).then((alive) => { if (!alive && isStandalone()) setPref("notify", false); });
  }, [prefs.lang, prefs.notify]);
  const change = async (v: boolean) => {
    setMsg("");
    if (!v) { setPref("notify", false); await disablePush(); return; }
    if (!isStandalone()) { setTut(true); return; }
    setBusy(true);
    try {
      const r = await enablePush(prefs.lang);
      if (r === "ok") setPref("notify", true);
      else setMsg(r === "denied" ? c.denied : c.unsupported);
    } catch { setMsg(c.unsupported); }
    setBusy(false);
  };
  return (
    <>
      <div className="settings-row">
        <div className="settings-row-copy">
          <strong>{t("notifyNew")}</strong>
          <span>{msg || t("notifyNewDesc")}</span>
        </div>
        <Switch className="pref-switch" aria-label={t("notifyNew")} disabled={busy} checked={prefs.notify} onCheckedChange={change} />
      </div>
      {tut && <InstallTutorial lang={prefs.lang} onClose={() => setTut(false)} />}
    </>
  );
}
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { Switch } from "@/components/ui/switch";
import { setPref, usePrefs } from "@/lib/prefs";

export const Route = createFileRoute("/ajustes")({
  head: () => ({
    meta: [
      { title: "Settings — AniVell" },
      { name: "description", content: "Playback, viewing, and developer information for Video." },
      { property: "og:title", content: "Settings — AniVell" },
      { property: "og:description", content: "Playback, viewing, and developer information for Video." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

type BoolPref = "autoplay" | "autoNext" | "reduceMotion" | "notify";
function SettingToggle({ label: lk, description: dk, pref }: { label: TKey; description: TKey; pref: BoolPref }) {
  const prefs = usePrefs();
  const t = useT();
  const label = t(lk), description = t(dk);
  return (
    <div className="settings-row">
      <div className="settings-row-copy">
        <strong>{label}</strong>
        <span>{description}</span>
      </div>
      <Switch className="pref-switch" aria-label={label} checked={prefs[pref]} onCheckedChange={(v) => setPref(pref, v)} />
    </div>
  );
}

const US_TXT = {
  es: { title: "Modo Ultra Smooth", desc: "Animaciones fluidas en toda la app, hasta 120 FPS si tu pantalla lo permite.", checking: "Analizando dispositivo…", warnTitle: "Rendimiento no garantizado", lead: "Este dispositivo puede no ofrecer un rendimiento óptimo con Ultra Smooth.", effects: "Posibles efectos", e: ["Mayor consumo de batería.", "Mayor temperatura del dispositivo.", "Posibles retrasos o pequeños tirones.", "Mayor consumo de recursos.", "La experiencia puede variar dependiendo del dispositivo."], go: "Activar de todos modos", cancel: "Cancelar", tier: { high: "Gama alta", mid: "Gama media", low: "Gama baja" } },
  en: { title: "Ultra Smooth Mode", desc: "Fluid animations across the whole app, up to 120 FPS when your screen supports it.", checking: "Checking device…", warnTitle: "Performance not guaranteed", lead: "This device may not deliver optimal performance with Ultra Smooth.", effects: "Possible effects", e: ["Higher battery usage.", "Higher device temperature.", "Possible delays or small stutters.", "Higher resource usage.", "Experience may vary depending on the device."], go: "Enable anyway", cancel: "Cancel", tier: { high: "High-end", mid: "Mid-range", low: "Low-end" } },
};

function UltraSmoothToggle() {
  const prefs = usePrefs();
  const t = useT();
  const L = t.lang === "es" ? US_TXT.es : US_TXT.en;
  const [busy, setBusy] = useState(false);
  const [warn, setWarn] = useState<{ tier: "high" | "mid" | "low"; hz: number } | null>(null);
  const onChange = async (v: boolean) => {
    if (!v) return setPref("ultraSmooth", false);
    setBusy(true);
    const { detectDevice } = await import("@/lib/ultra-smooth");
    const d = await detectDevice();
    setBusy(false);
    if (d.tier === "low") setWarn(d);
    else setPref("ultraSmooth", true);
  };
  useEffect(() => {
    if (!warn) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [warn]);
  const icons = [BatteryLow, Thermometer, Activity, Gauge, Phone2];
  return (
    <>
      <div className="settings-row">
        <div className="settings-row-copy">
          <strong>{L.title}</strong>
          <span>{busy ? L.checking : L.desc}</span>
        </div>
        <Switch className="pref-switch" aria-label={L.title} disabled={busy} checked={prefs.ultraSmooth} onCheckedChange={onChange} />
      </div>
      {warn && (
        <div className="us-warn" role="dialog" aria-modal="true" aria-label={L.warnTitle}>
          <div className="us-warn-top">
            <button className="us-warn-x" aria-label="Close" onClick={() => setWarn(null)}><XIcon strokeWidth={2.4} /></button>
          </div>
          <div className="us-warn-hero"><Wind strokeWidth={2} /></div>
          <h3>{L.warnTitle}</h3>
          <p className="us-warn-lead">{L.lead}</p>
          <p className="us-warn-meta">{L.tier[warn.tier]} · {warn.hz} Hz</p>
          <h4>{L.effects}</h4>
          <ul>
            {L.e.map((x, i) => {
              const I = icons[i]!;
              return <li key={x} style={{ animationDelay: `${100 + i * 60}ms` }}><I strokeWidth={2.2} aria-hidden="true" />{x}</li>;
            })}
          </ul>
          <div className="us-warn-actions">
            <button className="us-warn-go" onClick={() => { setPref("ultraSmooth", true); setWarn(null); }}>{L.go}</button>
            <button className="us-warn-cancel" onClick={() => setWarn(null)}>{L.cancel}</button>
          </div>
        </div>
      )}
    </>
  );
}

type Sec = [typeof Code, string, string];
const INFO: Record<string, { title: string; intro: string; items: Sec[] }> = {
  Honduras: {
    title: "Made in Honduras", intro: "An independent project from Central America",
    items: [
      [MapPin, "Origin", "AniVell is designed and developed in Honduras by a single independent developer."],
      [User, "Independent", "No studio, no investors. Every screen, line of code and decision is made by one person."],
      [Heart, "Community", "Built for anime fans across Latin America and the world, with a free and simple experience."],
      [Rocket, "Vision", "Show that world-class apps can be created from anywhere with passion and dedication."],
    ],
  },
  "Video App": {
    title: "AniVell 1.0", intro: "Dark, fast and mobile-first",
    items: [
      [Smartphone, "Mobile-first", "Designed for iPhone first, with a native-feeling layout, navigation and gestures."],
      [Moon, "Dark design", "A clean dark interface that keeps the focus on the content and is easy on the eyes."],
      [Zap, "Fast", "Lightweight pages and an in-app player so every chapter opens in seconds."],
      [Bell, "Notifications", "Real iOS notifications for new anime and chapters when added to the Home Screen."],
      [Shield, "Privacy", "No accounts needed. Your favorites, progress and settings stay on your device."],
    ],
  },
};

function InfoSheet({ k, onClose }: { k: string; onClose: () => void }) {
  const c = INFO[k]!;
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);
  return (
    <div className="tut-page" role="dialog" aria-modal="true" aria-label={c.title}>
      <header className="tut-bar">
        <span className="tut-bar-chrome">{k}</span>
        <button className="tut-close" aria-label="Close" onClick={onClose}><FlexClose /></button>
      </header>
      <div className="tut-body">
        <h3>{c.title}</h3>
        <p className="tut-intro">{c.intro}</p>
        <ol className="tut-steps">
          {c.items.map(([I, h, d], i) => (
            <li key={h} style={{ animationDelay: `${120 + i * 80}ms` }}>
              <span className="tut-num">{i + 1}</span>
              <span className="tut-icon"><I aria-hidden="true" strokeWidth={2.2} /></span>
              <span className="tut-copy"><strong>{h}</strong><small>{d}</small></span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, title, text }: { icon: typeof Code; title: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="settings-link" style={{ width: "100%", textAlign: "left" }} onClick={() => setOpen(true)}>
        <Icon aria-hidden="true" />
        <span className="settings-link-copy">
          <strong>{title}</strong>
          <small>{text}</small>
        </span>
        <ChevronRight className="settings-chevron" aria-hidden="true" />
      </button>
      {open && <InfoSheet k={title} onClose={() => setOpen(false)} />}
    </>
  );
}

const DEV_ICONS = [User, CalendarDays, Terminal, Cpu, Brush, Rocket];
const DEV_SECTIONS: [string, string][] = [
  ["About the developer", "Sam Takumi is an independent software developer from Honduras. He designs, codes and maintains AniVell on his own, with a focus on clean interfaces, speed and a native-feeling mobile experience."],
  ["How AniVell was built", "AniVell was planned, designed and developed over several weeks of daily work. It started as a set of mobile screens and grew into a full platform with a catalog, an in-app player, seasons, chapter progress and notifications."],
  ["Development environment", "The app was built on Kali Linux, using a terminal-first workflow, Git for version control and modern web tooling. Every screen was tested on iPhone to feel as close as possible to a native app."],
  ["Technology", "React and TypeScript power the interface, with a fast server layer, a cloud database for the catalog and Web Push for real notifications on iOS when the app is added to the Home Screen."],
  ["Design principles", "Dark, minimal and fast. No clutter, no distractions: just the content, clear navigation and smooth animations that respect your device settings."],
  ["Mission", "Make discovering and watching anime simple, accessible and free, with an experience that feels premium on every device."],
];
const DEV_STATS: [string, string][] = [["Weeks", "6+"], ["Languages", "15"], ["Platform", "iOS / Web"]];

function DeveloperSheet({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);
  return (
    <div className="tut-page" role="dialog" aria-modal="true" aria-label="App Developer">
      <header className="tut-bar">
        <span className="tut-bar-chrome"><Code aria-hidden="true" /> App Developer</span>
        <button className="tut-close" aria-label="Close" onClick={onClose}><FlexClose /></button>
      </header>
      <div className="tut-body">
        <h3>Built by Sam Takumi</h3>
        <p className="tut-intro">Independent developer · Honduras</p>
        <div className="dev-stats">
          {DEV_STATS.map(([k, v]) => (<div key={k}><strong>{v}</strong><small>{k}</small></div>))}
        </div>
        <ol className="tut-steps">
          {DEV_SECTIONS.map(([h, d], i) => (
            <li key={h} style={{ animationDelay: `${120 + i * 80}ms` }}>
              <span className="tut-num">{i + 1}</span>
              <span className="tut-icon">{(() => { const I = DEV_ICONS[i] ?? Layers; return <I aria-hidden="true" strokeWidth={2.2} />; })()}</span>
              <span className="tut-copy"><strong>{h}</strong><small>{d}</small></span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function MusicChip() {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pct, setPct] = useState(0);
  const [time, setTime] = useState({ cur: 0, dur: 0 });
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) void a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    else { a.pause(); setPlaying(false); }
  };
  return (
    <span className={`music-chip${playing ? " is-playing" : ""}`}>
      <span className="music-eq" aria-hidden="true"><i /><i /><i /><i /></span>
      <span className="music-copy">
        <span className="music-title">Audio</span>
        <span className="music-bar"><span style={{ width: `${pct}%` }} /></span>
        <span className="music-time"><span>{fmt(time.cur)}</span><span>{time.dur ? fmt(time.dur) : "--:--"}</span></span>
      </span>
      <Button variant="ghost" size="icon" type="button" className="music-btn" aria-label={playing ? "Pause audio" : "Play audio"} onClick={toggle}>
        {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
      </Button>
      <audio
        ref={ref}
        src={profileAudio.url}
        preload="metadata"
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration || 0; setTime((t) => ({ ...t, dur: d })); }}
        onTimeUpdate={(e) => { const a = e.currentTarget; setPct(a.duration ? (a.currentTime / a.duration) * 100 : 0); setTime({ cur: a.currentTime, dur: a.duration || 0 }); }}
        onEnded={() => { setPlaying(false); setPct(0); }}
        onPause={() => setPlaying(false)}
      />
    </span>
  );
}

function SettingsPage() {
  const [devOpen, setDevOpen] = useState(false);
  const t = useT();
  const prefs = usePrefs();
  return (
    <VideoShell>
      <ScreenHeader title="settings" />
      <section className="settings-section settings-flat">
        <h2>{t("developer")}</h2>
        <div className="settings-group">
          <div className="developer-row developer-discord-profile">
            <div className="developer-banner" aria-hidden="true">
              <img src={profileCover.url} alt="" decoding="async" />
            </div>
            <span className="developer-avatar-ring">
              <DeveloperMedia className="profile-avatar" mp4={profileAvatar.url} poster={profileAvatarPoster.url} label="Sam Takumi" />
            </span>
            <div className="developer-copy">
              <strong><span className="developer-name-anim">Sam Takumi</span><svg className="developer-verified" viewBox="0 0 24 24" role="img" aria-label="Verified"><path fill="currentColor" d="m12 1 2.8 2.2 3.5.3 1.3 3.3 2.8 2.2-.9 3.4.9 3.4-2.8 2.2-1.3 3.3-3.5.3L12 23l-2.8-2.2-3.5-.3-1.3-3.3-2.8-2.2.9-3.4-.9-3.4 2.8-2.2 1.3-3.3 3.5-.3Z"/><path className="developer-verified-check" d="m7.5 12 3 3 6-6" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/></svg></strong>
              <dl className="developer-profile-stats" data-no-translate translate="no" aria-label="Profile statistics">
                <div><dd>120</dd><dt>Siguiendo</dt></div>
                <div><dd>27.000</dd><dt>Seguidores</dt></div>
                <div><dd>5 M</dd><dt>Likes</dt></div>
              </dl>
              <span className="developer-desc developer-desc-clean developer-bio" lang="zh-Hans" data-no-translate translate="no">在幻想与情感交织的世界里，有时最伟大的魔法并不属于另一个世界，而是遇见一个愿意接受真实自己的那个人。</span>
              <div className="developer-socials-block">
                <h3 className="developer-socials-title">Redes sociales</h3>
                <div className="developer-socials" aria-label="Social profiles">
                  <a className="is-tiktok" href="https://www.tiktok.com/@nriiux" target="_blank" rel="noopener noreferrer" aria-label="TikTok · @nriiux" title="TikTok · @nriiux"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.26 1.79v4.03c-1.46-.05-2.93-.35-4.26-.98-.58-.26-1.12-.6-1.65-.94-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.71 2.58-4.95 1.66-1.45 3.98-2.14 6.15-1.73.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.01.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.02-.01-8.03.02-12.04Z" /></svg></a>
                  <a className="is-instagram" href="https://www.instagram.com/nryukx" target="_blank" rel="noopener noreferrer" aria-label="Instagram · @nryukx" title="Instagram · @nryukx"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 0C8.74 0 8.33.014 7.05.072 2.7.27.27 2.7.072 7.05.014 8.33 0 8.74 0 12s.014 3.67.072 4.95C.27 21.3 2.7 23.73 7.05 23.928 8.33 23.986 8.74 24 12 24s3.67-.014 4.95-.072c4.35-.198 6.78-2.628 6.978-6.978C23.986 15.67 24 15.26 24 12s-.014-3.67-.072-4.95C23.73 2.7 21.3.27 16.95.072 15.67.014 15.26 0 12 0Zm0 2.162c3.2 0 3.58.012 4.85.07 3.26.149 4.77 1.659 4.918 4.918.058 1.27.07 1.65.07 4.85s-.012 3.58-.07 4.85c-.149 3.26-1.659 4.77-4.918 4.918-1.27.058-1.65.07-4.85.07s-3.58-.012-4.85-.07c-3.26-.149-4.77-1.659-4.918-4.918-.058-1.27-.07-1.65-.07-4.85s.012-3.58.07-4.85c.149-3.26 1.659-4.77 4.918-4.918 1.27-.058 1.65-.07 4.85-.07Zm0 3.676a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324ZM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm6.406-11.845a1.44 1.44 0 1 0 0 2.88 1.44 1.44 0 0 0 0-2.88Z" /></svg></a>
                  <MusicChip />
                </div>
              </div>
              <DeveloperTools />
            </div>
          </div>
          <button type="button" className="settings-link" style={{ width: "100%", textAlign: "left" }} onClick={() => setDevOpen(true)}>
            <Code aria-hidden="true" />
            <span className="settings-link-copy">
              <strong>App Developer</strong>
              <small>Design, code and content engine</small>
            </span>
            <ChevronRight className="settings-chevron" aria-hidden="true" />
          </button>
          <InfoRow icon={MapPin} title="Honduras" text="Building Video as an independent project" />
          <InfoRow icon={Globe} title="Video App" text="Versión 5.1+Plus And Mobile & Linux" />
          <a
            className="settings-link"
            href="https://www.instagram.com/nryukx?stkn=MTBxcml3dHR6OXJsaA%3D%3D&utm_source=qr"
            target="_blank"
            rel="noreferrer"
          >
            <Instagram aria-hidden="true" />
            <span className="settings-link-copy">
              <strong>Instagram</strong>
              <small>Instagram</small>
            </span>
            <ChevronRight className="settings-chevron" aria-hidden="true" />
          </a>
        </div>
        <SetArt k="developer" />
      </section>

      <section className="settings-section settings-flat">
        <h2>{t("appearance")}</h2>
        <div className="settings-group">
          <label className="settings-row">
            <div className="settings-row-copy">
              <strong>{t("language")}</strong>
              <span>{t("languageDesc")}</span>
            </div>
            <span className="lang-select">
              <Languages aria-hidden="true" />
              <select data-no-translate aria-label={t("language")} value={prefs.lang} onChange={(e) => setPref("lang", e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.name}</option>
                ))}
              </select>
            </span>
          </label>
          <div className="settings-row settings-row-stack">
            <div className="settings-row-copy">
              <strong>{t("accentColor")}</strong>
              <span>{t("accentDesc")}</span>
            </div>
            <div className="accent-swatches" role="radiogroup" aria-label={t("accentColor")}>
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  role="radio"
                  aria-checked={prefs.accent === a.id}
                  aria-label={a.id}
                  className="accent-swatch"
                  style={{ background: a.color, color: a.fg }}
                  onClick={() => setPref("accent", a.id)}
                >
                  {prefs.accent === a.id && <Check aria-hidden="true" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="settings-section settings-flat">
        <h2>{t("viewing")}</h2>
        <div className="settings-group">
          <SettingToggle label="autoplay" description="autoplayDesc" pref="autoplay" />
          <SettingToggle label="autoNext" description="autoNextDesc" pref="autoNext" />
          <SettingToggle label="reduceMotion" description="reduceMotionDesc" pref="reduceMotion" />
          <UltraSmoothToggle />
        </div>
      </section>

      <section className="settings-section settings-flat">
        <h2>{t("notifications")}</h2>
        <SetArt k="notifications" />
        <div className="settings-group">
          <PushToggle />
        </div>
      </section>
    {devOpen && <DeveloperSheet onClose={() => setDevOpen(false)} />}
    </VideoShell>
  );
}
