import { createFileRoute } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { ScreenHeader, VideoShell } from "@/components/video-shell";

export const Route = createFileRoute("/buscar")({
  head: () => ({
    meta: [
      { title: "Buscar — Video" },
      { name: "description", content: "Pantalla de búsqueda de la aplicación de video." },
      { property: "og:title", content: "Buscar — Video" },
      { property: "og:description", content: "Pantalla de búsqueda de la aplicación de video." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SearchPage,
});

function SearchPage() {
  return (
    <VideoShell>
      <ScreenHeader title="Buscar" />
      <div className="search-field" role="search">
        <Search aria-hidden="true" />
        <input aria-label="Buscar videos" placeholder="Buscar" type="search" />
      </div>
      <div className="search-empty">
        <Search aria-hidden="true" />
        <p>Empieza a escribir para buscar</p>
      </div>
    </VideoShell>
  );
}
