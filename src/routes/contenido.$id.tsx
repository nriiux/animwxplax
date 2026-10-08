import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronLeft, Film, Heart, LayoutGrid, List, Play } from "lucide-react";
import { VideoShell } from "@/components/video-shell";
import { contentQuery } from "@/lib/catalog-query";
import { useProgress } from "@/lib/progress";
import { useT } from "@/lib/i18n";
import { toggleFavorite, useFavorites } from "@/lib/favorites";

function FavoriteButton({ id }: { id: string }) {
  const favs = useFavorites();
  const on = favs.includes(id);
  const [pop, setPop] = useState(0);
  return (
    <button
      type="button"
      className="fav-btn"
      data-on={on}
      aria-pressed={on}
      aria-label={on ? "Remove from favorites" : "Add to favorites"}
      onClick={() => { toggleFavorite(id); setPop((n) => n + 1); }}
    >
      <span key={pop} className="fav-burst" data-anim={pop > 0 && !on ? "off" : pop > 0 ? "on" : ""} />
      <Heart key={`h${pop}`} className="fav-heart" aria-hidden="true" />
    </button>
  );
}

type Ep = { id: string; chapter: number; title: string | null; season?: number | null };

function ChapterList({ episodes, cover }: { episodes: Ep[]; cover: string | null }) {
  const [grid, setGrid] = useState(false);
  const progress = useProgress();
  const t = useT();
  const seasons = [...new Set(episodes.map((e) => e.season ?? 1))].sort((a, b) => a - b);
  const [season, setSeason] = useState(() => {
    const next = episodes.find((e) => progress[e.id] !== "done");
    return next?.season ?? seasons[0] ?? 1;
  });
  const shown = seasons.length > 1 ? episodes.filter((e) => (e.season ?? 1) === season) : episodes;
  return (
    <section className="chapters">
      <div className="chapters-head">
        <h2>{t("chapters")}</h2>
        <div className="chapters-toggle">
          <button aria-label={t("list")} data-active={!grid} onClick={() => setGrid(false)}><List /></button>
          <button aria-label={t("grid")} data-active={grid} onClick={() => setGrid(true)}><LayoutGrid /></button>
        </div>
      </div>
      {seasons.length > 1 && (
        <div className="season-tabs" role="tablist">
          {seasons.map((n) => (
            <button key={n} role="tab" aria-selected={n === season} data-active={n === season} onClick={() => setSeason(n)}>
              T{n}
            </button>
          ))}
        </div>
      )}
      <p className="chapters-meta">{shown.length} {t("chaptersCount")}</p>
      <div className={grid ? "chapters-grid" : "chapters-list"}>
        {shown.map((e) => {
          const desc = e.title && !/^\s*(cap[ií]tulo|episod(e|io)|ep\.?)\s*\d+\s*$/i.test(e.title) ? e.title : null;
          return (
            <Link key={e.id} to="/ver/$id" params={{ id: e.id }} className="chapter-card" data-status={progress[e.id] ?? "none"}>
              <div className="chapter-thumb">
                {cover ? <img src={cover} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Film aria-hidden="true" />}
                <span className="chapter-play"><Play aria-hidden="true" /></span>
              </div>
              <div className="chapter-text">
                <strong>{t.chapter(e.chapter)}</strong>
                {desc && <span>{desc}</span>}
                {progress[e.id] && <em>{progress[e.id] === "done" ? t("watched") : t("inProgress")}</em>}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export const Route = createFileRoute("/contenido/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(contentQuery(params.id)),
  head: ({ loaderData }) => {
    const t = loaderData?.title ?? "Content";
    const d = loaderData?.description?.slice(0, 150) ?? `Capítulos de ${t} en AniVell.`;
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
  const t = useT();
  if (!data)
    return (
      <VideoShell>
        <p className="catalog-note">Content not found.</p>
      </VideoShell>
    );
  return (
    <VideoShell>
      <Link to="/coleccion" className="back-link">
        <ChevronLeft aria-hidden="true" /> {t("collection")}
      </Link>
      <div className="content-hero">
        <div className="catalog-cover">
          {data.cover_url ? <img src={data.cover_url} alt={data.title} referrerPolicy="no-referrer" /> : <Film aria-hidden="true" />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>{data.title}</h1>
          <span>{data.episodes.length ? `${data.episodes.length} ${t("chaptersCount")}` : data.kind === "movie" ? t("movie") : t("series")}</span>
        </div>
        <FavoriteButton id={data.id} />
      </div>
      {data.description && <p className="content-description">{data.description}</p>}
      {data.episodes.length > 0 && <ChapterList episodes={data.episodes} cover={data.cover_url} />}
    </VideoShell>
  );
}
