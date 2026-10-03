import { createFileRoute } from "@tanstack/react-router";
import { EmptyMediaStructure, ScreenHeader, VideoShell } from "@/components/video-shell";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Inicio — Video" },
      { name: "description", content: "Interfaz principal de la aplicación de video." },
      { property: "og:title", content: "Inicio — Video" },
      { property: "og:description", content: "Interfaz principal de la aplicación de video." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <VideoShell>
      <ScreenHeader title="Inicio" />
      <EmptyMediaStructure />
    </VideoShell>
  );
}
