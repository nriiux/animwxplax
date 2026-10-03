import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { ScreenHeader, VideoShell } from "@/components/video-shell";

export const Route = createFileRoute("/descargas")({
  head: () => ({
    meta: [
      { title: "Descargas — Video" },
      { name: "description", content: "Pantalla de descargas de la aplicación de video." },
      { property: "og:title", content: "Descargas — Video" },
      { property: "og:description", content: "Pantalla de descargas de la aplicación de video." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DownloadsPage,
});

function DownloadsPage() {
  return (
    <VideoShell>
      <ScreenHeader title="Descargas" />
      <div className="quiet-empty">
        <Download aria-hidden="true" />
      </div>
    </VideoShell>
  );
}
