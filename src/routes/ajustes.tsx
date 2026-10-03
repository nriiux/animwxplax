import { createFileRoute } from "@tanstack/react-router";
import { ChevronRight, Instagram } from "lucide-react";
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/ajustes")({
  head: () => ({
    meta: [
      { title: "Ajustes — Video" },
      { name: "description", content: "Preferencias y datos de desarrollo de la aplicación de video." },
      { property: "og:title", content: "Ajustes — Video" },
      { property: "og:description", content: "Preferencias y datos de desarrollo de la aplicación de video." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingToggle({ label, defaultChecked = false }: { label: string; defaultChecked?: boolean }) {
  return (
    <div className="settings-row">
      <span>{label}</span>
      <Switch aria-label={label} defaultChecked={defaultChecked} />
    </div>
  );
}

function SettingsPage() {
  return (
    <VideoShell>
      <ScreenHeader title="Ajustes" />
      <section className="settings-section">
        <h2>Reproducción</h2>
        <div className="settings-group">
          <SettingToggle label="Doble toque para avanzar" defaultChecked />
          <SettingToggle label="Marcas de tiempo" defaultChecked />
          <SettingToggle label="Reproducción automática" />
        </div>
      </section>

      <section className="settings-section">
        <h2>Seguimiento</h2>
        <div className="settings-group">
          <SettingToggle label="Seguimiento automático" defaultChecked />
        </div>
      </section>

      <section className="settings-section">
        <h2>Desarrollador</h2>
        <div className="settings-group">
          <div className="developer-row">
            <div className="developer-mark" aria-hidden="true">S</div>
            <div className="developer-copy">
              <strong>Sam-Kun</strong>
              <span>Desarrollador</span>
            </div>
          </div>
          <a
            className="settings-link"
            href="https://www.instagram.com/nryukx?stkn=MTBxcml3dHR6OXJsaA%3D%3D&utm_source=qr"
            target="_blank"
            rel="noreferrer"
          >
            <Instagram aria-hidden="true" />
            <span>Instagram</span>
            <ChevronRight className="settings-chevron" aria-hidden="true" />
          </a>
        </div>
      </section>
    </VideoShell>
  );
}
