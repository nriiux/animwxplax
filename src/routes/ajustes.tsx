import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Instagram, ShieldCheck } from "lucide-react";
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { Switch } from "@/components/ui/switch";
import developerProfile from "@/assets/developer-profile.jpeg.asset.json";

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

function SettingToggle({
  label,
  description,
  defaultChecked = false,
}: {
  label: string;
  description: string;
  defaultChecked?: boolean;
}) {
  return (
    <div className="settings-row">
      <div className="settings-row-copy">
        <strong>{label}</strong>
        <span>{description}</span>
      </div>
      <Switch aria-label={label} defaultChecked={defaultChecked} />
    </div>
  );
}

function SettingsPage() {
  return (
    <VideoShell>
      <ScreenHeader title="Settings" />
      <section className="settings-section">
        <h2>Playback</h2>
        <div className="settings-group">
          <SettingToggle label="Autoplay" description="Start the next video automatically" />
          <SettingToggle label="Double-tap to seek" description="Skip forward or back with two taps" defaultChecked />
          <SettingToggle label="Show timestamps" description="Display time markers while watching" defaultChecked />
        </div>
      </section>

      <section className="settings-section">
        <h2>Viewing</h2>
        <div className="settings-group">
          <SettingToggle label="Remember progress" description="Continue videos where you left off" defaultChecked />
          <SettingToggle label="Reduce motion" description="Limit interface animations" />
        </div>
      </section>

      <section className="settings-section">
        <h2>Developer</h2>
        <div className="settings-group">
          <div className="developer-row">
            <img className="developer-avatar" src={developerProfile.url} alt="Sam-Kun" />
            <div className="developer-copy">
              <strong>Sam-Kun</strong>
              <span>App developer</span>
            </div>
          </div>
          <a
            className="settings-link"
            href="https://www.instagram.com/nryukx?stkn=MTBxcml3dHR6OXJsaA%3D%3D&utm_source=qr"
            target="_blank"
            rel="noreferrer"
          >
            <Instagram aria-hidden="true" />
            <span className="settings-link-copy">
              <strong>Instagram</strong>
              <small>Follow Sam-Kun</small>
            </span>
            <ChevronRight className="settings-chevron" aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="settings-section">
        <h2>Content</h2>
        <div className="settings-group">
          <Link className="settings-link" to="/admin">
            <ShieldCheck aria-hidden="true" />
            <span className="settings-link-copy">
              <strong>Admin panel</strong>
              <small>Manage sources and sync</small>
            </span>
            <ChevronRight className="settings-chevron" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </VideoShell>
  );
}
