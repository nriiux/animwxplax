import { createFileRoute } from "@tanstack/react-router";
import { BadgeCheck, ChevronRight, Code, Globe, Instagram, MapPin } from "lucide-react";
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { Switch } from "@/components/ui/switch";
import { setPref, usePrefs, type Prefs } from "@/lib/prefs";
import profile from "@/assets/profile-lain.jpeg.asset.json";

export const Route = createFileRoute("/ajustes")({
  head: () => ({
    meta: [
      { title: "Settings — Video" },
      { name: "description", content: "Playback, viewing, and developer information for Video." },
      { property: "og:title", content: "Settings — Video" },
      { property: "og:description", content: "Playback, viewing, and developer information for Video." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingToggle({ label, description, pref }: { label: string; description: string; pref: keyof Prefs }) {
  const prefs = usePrefs();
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
  return (
    <VideoShell>
      <ScreenHeader title="Settings" />
      <section className="settings-section">
        <h2>Developer</h2>
        <div className="settings-group">
          <div className="developer-row">
            <span className="developer-avatar-ring">
              <img src={profile.url} alt="Marlon Veyr" />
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
        <h2>Viewing</h2>
        <div className="settings-group">
          <SettingToggle label="Autoplay" description="Start episodes as soon as they open" pref="autoplay" />
          <SettingToggle label="Next episode automatically" description="Jump to the next episode when one ends" pref="autoNext" />
          <SettingToggle label="Reduce motion" description="Limit interface animations" pref="reduceMotion" />
        </div>
      </section>
    </VideoShell>
  );
}
