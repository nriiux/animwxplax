import { createFileRoute } from "@tanstack/react-router";
import { BadgeCheck, Check, ChevronRight, Code, Globe, Instagram, Languages, MapPin } from "lucide-react";
import { useT, LANGUAGES, type TKey } from "@/lib/i18n";
import { ACCENTS } from "@/lib/accents";
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { Switch } from "@/components/ui/switch";
import { setPref, usePrefs } from "@/lib/prefs";
import profile from "@/assets/profile-lain.jpeg";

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

function InfoRow({ icon: Icon, title, text }: { icon: typeof Code; title: string; text: string }) {
  return (
    <div className="settings-link">
      <Icon aria-hidden="true" />
      <span className="settings-link-copy">
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
      <span />
    </div>
  );
}

function SettingsPage() {
  const t = useT();
  const prefs = usePrefs();
  return (
    <VideoShell>
      <ScreenHeader title="settings" />
      <section className="settings-section">
        <h2>{t("developer")}</h2>
        <div className="settings-group">
          <div className="developer-row">
            <span className="developer-avatar-ring">
              <img src={profile} alt="Marlon Veyr" />
            </span>
            <div className="developer-copy">
              <strong>Marlon Veyr <BadgeCheck aria-label="Verified" /></strong>
              <span>Независимый разработчик современных платформ для просмотра аниме.</span>
            </div>
          </div>
          <InfoRow icon={Code} title="App Developer" text="Design, code and content engine" />
          <InfoRow icon={MapPin} title="Honduras" text="Building Video as an independent project" />
          <InfoRow icon={Globe} title="Video App" text="Version 1.0 · Dark, fast and mobile-first" />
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
      </section>

      <section className="settings-section">
        <h2>{t("appearance")}</h2>
        <div className="settings-group">
          <label className="settings-row">
            <div className="settings-row-copy">
              <strong>{t("language")}</strong>
              <span>{t("languageDesc")}</span>
            </div>
            <span className="lang-select">
              <Languages aria-hidden="true" />
              <select aria-label={t("language")} value={prefs.lang} onChange={(e) => setPref("lang", e.target.value)}>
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

      <section className="settings-section">
        <h2>{t("viewing")}</h2>
        <div className="settings-group">
          <SettingToggle label="autoplay" description="autoplayDesc" pref="autoplay" />
          <SettingToggle label="autoNext" description="autoNextDesc" pref="autoNext" />
          <SettingToggle label="reduceMotion" description="reduceMotionDesc" pref="reduceMotion" />
        </div>
      </section>

      <section className="settings-section">
        <h2>{t("notifications")}</h2>
        <div className="settings-group">
          <SettingToggle label="notifyNew" description="notifyNewDesc" pref="notify" />
        </div>
      </section>
    </VideoShell>
  );
}
