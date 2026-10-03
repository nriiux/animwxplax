import { createFileRoute } from "@tanstack/react-router";
import { LibraryBig } from "lucide-react";
import { ScreenHeader, VideoShell } from "@/components/video-shell";

export const Route = createFileRoute("/coleccion")({
  head: () => ({
    meta: [
      { title: "Colección — Video" },
      { name: "description", content: "Colección personal de la aplicación de video." },
      { property: "og:title", content: "Colección — Video" },
      { property: "og:description", content: "Colección personal de la aplicación de video." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CollectionPage,
});

function CollectionPage() {
  return (
    <VideoShell>
      <ScreenHeader title="Colección" />
      <div className="quiet-empty">
        <LibraryBig aria-hidden="true" />
      </div>
    </VideoShell>
  );
}
