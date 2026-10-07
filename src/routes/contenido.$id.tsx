import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronLeft, Film, Play } from "lucide-react";
import { VideoShell } from "@/components/video-shell";
import { contentQuery } from "@/lib/catalog-query";

export const Route = createFileRoute("/contenido/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(contentQuery(params.id)),
  head: ({ loaderData }) => {
    const t = loaderData?.title ?? "Content";
    const d = loaderData?.description?.slice(0, 150) ?? `Episodes of ${t} on AniVell.`;
    return {
      meta: [
        { title: `${t} — AniVell` },
        { name: "description", content: d },
        { property: "og:title", content: `${t} — AniVell` },
        { property: "og:description", content: d },
        { property: "og:type", content: "video.tv_show" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  errorComponent: () => (
    <VideoShell>
      <p className="catalog-note">Could not load this content.</p>
    </VideoShell>
  ),
  notFoundComponent: () => (
    <VideoShell>
      <p className="catalog-note">Content not found.</p>
    </VideoShell>
  ),
  component: ContentPage,
});

function ContentPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(contentQuery(id));
  if (!data)
    return (
      <VideoShell>
        <p className="catalog-note">Content not found.</p>
      </VideoShell>
    );
  return (
    <VideoShell>
      <Link to="/coleccion" className="back-link">
        <ChevronLeft aria-hidden="true" /> Collection
      </Link>
      <div className="content-hero">
        <div className="catalog-cover">
          {data.cover_url ? <img src={data.cover_url} alt={data.title} referrerPolicy="no-referrer" /> : <Film aria-hidden="true" />}
        </div>
        <div>
          <h1>{data.title}</h1>
          <span>{data.episodes.length ? `${data.episodes.length} episodes` : data.kind === "movie" ? "Movie" : "Series"}</span>
        </div>
      </div>
      {data.description && <p className="content-description">{data.description}</p>}
      {data.episodes.length > 0 && (
        <section className="settings-section">
          <h2>Episodes</h2>
          <div className="settings-group">
            {data.episodes.map((e, i) => (
              <Link key={e.id} to="/ver/$id" params={{ id: e.id }} className="episode-row">
                <span className="episode-num">
                  {e.season != null ? `S${e.season} · ` : ""}
                  {e.number ?? i + 1}
                </span>
                <strong>{e.title || `Episode ${e.number ?? i + 1}`}</strong>
                <Play className="episode-play" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </VideoShell>
  );
}
