import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { House, Film, Heart, LayoutGrid, List, Play, Layers, Clapperboard } from "@/components/app-icons";
import { VideoShell } from "@/components/video-shell";
import { contentQuery, extrasQuery } from "@/lib/catalog-query";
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

function ChapterList({ episodes, cover, images }: { episodes: Ep[]; cover: string | null; images: string[] }) {
  const [grid, setGrid] = useState(true);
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
        <h2><Clapperboard aria-hidden="true" className="chapters-ico" />{t("chapters")}</h2>
        <div className="chapters-toggle">
          <button aria-label={t("list")} data-active={!grid} onClick={() => setGrid(false)}><List /></button>
          <button aria-label={t("grid")} data-active={grid} onClick={() => setGrid(true)}><LayoutGrid /></button>
        </div>
      </div>
      {seasons.length > 1 && (
        <div className="season-tabs" role="tablist">
          {seasons.map((n) => {
            const count = episodes.filter((e) => (e.season ?? 1) === n).length;
            const done = episodes.filter((e) => (e.season ?? 1) === n && progress[e.id] === "done").length;
            return (
              <button key={n} role="tab" aria-selected={n === season} data-active={n === season} onClick={() => setSeason(n)}>
                <span className="st-ico"><Layers aria-hidden="true" /></span>
                <span className="st-text">
                  <b>Temporada {n}</b>
                  <small>{count} {t("chaptersCount")}</small>
                </span>
                <i className="st-bar" style={{ ["--p" as string]: `${count ? (done / count) * 100 : 0}%` }} />
              </button>
            );
          })}
        </div>
      )}
      <p className="chapters-meta"><Play aria-hidden="true" />{seasons.length > 1 ? `Temporada ${season} · ` : ""}{shown.length} {t("chaptersCount")}</p>
      <div className={grid ? "chapters-grid" : "chapters-list"}>
        {shown.map((e, n) => {
          const img = images.length ? images[(Math.max(e.chapter, 1) - 1) % images.length] : cover;
          const desc = e.title && !/^\s*(cap[ií]tulo|episod(e|io)|ep\.?)\s*\d+\s*$/i.test(e.title) ? e.title : null;
          return (
            <Link key={e.id} to="/ver/$id" params={{ id: e.id }} className="chapter-card" data-status={progress[e.id] ?? "none"}>
              <div className="chapter-thumb">
                {img ? <img src={img} alt="" loading={n < 6 ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" onError={(ev) => { if (cover && ev.currentTarget.src !== cover) ev.currentTarget.src = cover; }} /> : <Film aria-hidden="true" />}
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
  loader: async ({ context, params }) => {
    const d = await context.queryClient.ensureQueryData(contentQuery(params.id));
    if (d?.title && typeof window !== "undefined") void context.queryClient.prefetchQuery(extrasQuery(d.title));
    return d;
  },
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
  const { data: extras } = useQuery({ ...extrasQuery(data?.title ?? ""), enabled: !!data?.title });
  if (!data)
    return (
      <VideoShell>
        <p className="catalog-note">Content not found.</p>
      </VideoShell>
    );
  return (
    <VideoShell>
      <Link to="/" className="home-exit"><House aria-hidden="true" /> {t("home")}</Link>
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
      <Description text={data.description ?? extras?.description ?? null} kind={data.kind} count={data.episodes.length} seasons={new Set(data.episodes.map((e) => e.season ?? 1)).size} />
      {data.episodes.length > 0 && <ChapterList episodes={data.episodes} cover={data.cover_url} images={extras?.images ?? []} />}
    </VideoShell>
  );
}

const Ico = {
  series: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7.5 3.5h9" opacity=".55"/><path d="M5.5 6.5h13" opacity=".8"/><path d="M20.5 13v4.5a2.5 2.5 0 0 1-2.5 2.5H6a2.5 2.5 0 0 1-2.5-2.5V12A2.5 2.5 0 0 1 6 9.5h12"/><path d="M10.4 12.3v4.4l3.8-2.2-3.8-2.2Z" fill="currentColor"/></svg>,
};

function Description({ text, kind, count, seasons }: { text: string | null; kind: string; count: number; seasons: number }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const clean = text.trim();
  return (
    <div className="cd-box">
      <div className="cd-meta">
        <span className="cd-chip">{kind === "movie" ? <Film aria-hidden="true" /> : Ico.series}{kind === "movie" ? "Película" : "Serie"}</span>
        {count > 0 && <span className="cd-chip"><Layers aria-hidden="true" />{seasons > 1 ? `${seasons} temporadas` : `${count} capítulos`}</span>}
        <i className="cd-hd">HD</i>
      </div>
      <p className="content-description" data-open={open}>{clean}</p>
      {clean.length > 220 && <button type="button" className="cd-more" onClick={() => setOpen((v) => !v)}>{open ? "Ver menos" : "Ver más"}</button>}
    </div>
  );
}
