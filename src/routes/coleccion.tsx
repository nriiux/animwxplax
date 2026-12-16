import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { nativeQuery } from "@/lib/zen-queries";
import { Heart, Play } from "@/components/app-icons";
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { Cover } from "@/components/animex-ui";
import { useCollection } from "@/lib/animex-store";

export const Route = createFileRoute("/coleccion")({
  head: () => ({
    meta: [
      { title: "Colección — AniVell" },
      { name: "description", content: "Tus animes favoritos y tu historial de reproducción en AniVell." },
      { property: "og:title", content: "Colección — AniVell" },
      { property: "og:description", content: "Tus animes favoritos y tu historial de reproducción en AniVell." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CollectionPage,
});

const mins = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const date = (t: number) => new Date(t).toLocaleDateString("es-HN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function CollectionPage() {
  const qc = useQueryClient();
  const { favorites, history } = useCollection();
  const [tab, setTab] = useState<"fav" | "hist">("fav");
  const hist = Object.values(history).sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <VideoShell>
      <ScreenHeader title="collection" />
      <div className="ax-seg" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "fav"} data-on={tab === "fav"} onClick={() => setTab("fav")}>Favoritos · {favorites.length}</button>
        <button type="button" role="tab" aria-selected={tab === "hist"} data-on={tab === "hist"} onClick={() => setTab("hist")}>Historial · {hist.length}</button>
      </div>
      {tab === "fav" ? (
        favorites.length ? (
          <div className="ax-grid">
            {favorites.map((f) => (
              <Link key={f.anilistId} to="/anime/$slug" params={{ slug: f.slug }} className="ax-poster">
                <span className="ax-poster-img"><Cover src={f.cover} alt={f.title} /></span>
                <strong>{f.title}</strong>
              </Link>
            ))}
          </div>
        ) : (
          <div className="quiet-empty"><Heart aria-hidden="true" /><p className="catalog-note">Toca el corazón en la ficha de un anime para guardarlo aquí.</p></div>
        )
      ) : hist.length ? (
        <div className="ax-hist">
          {hist.map((h) => (
            <div key={h.anilistId} className="ax-hist-row">
              <Link to="/anime/$slug" params={{ slug: h.slug }} className="ax-hist-img"><Cover src={h.cover} alt="" /></Link>
              <Link to="/anime/$slug" params={{ slug: h.slug }} className="ax-hist-copy">
                <strong>{h.title}</strong>
                <small>Episodio {h.episode}{h.position ? ` · min ${mins(h.position)}` : ""}</small>
                <small>{date(h.updatedAt)}</small>
                {h.duration > 0 && <span className="ax-hist-bar"><i style={{ width: `${Math.min(100, (h.position / h.duration) * 100)}%` }} /></span>}
              </Link>
              <Link to="/episodio/$slug/$anilistId/$episode" params={{ slug: h.slug, anilistId: String(h.anilistId), episode: String(h.episode) }} className="ax-hist-play" aria-label="Continuar" onPointerDown={() => void qc.prefetchQuery(nativeQuery(h.slug, h.anilistId, h.episode))}>
                <Play fill="currentColor" strokeWidth={0} />
              </Link>
            </div>
          ))}
        </div>
      ) : (
        <div className="quiet-empty"><Play aria-hidden="true" /><p className="catalog-note">Los episodios que veas aparecerán aquí.</p></div>
      )}
    </VideoShell>
  );
}
