import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { VideoShell } from "@/components/video-shell";
import { ChevronLeft, Heart, Play, Search } from "@/components/app-icons";
import { AxError, Cover, Skel } from "@/components/animex-ui";
import { animeQuery, STATUS_LABEL } from "@/lib/animex";
import { toggleSaved, useCollection } from "@/lib/animex-store";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { nativeQuery } from "@/lib/zen-queries";
import { SeasonList } from "@/components/season-list";

export const Route = createFileRoute("/anime/$slug")({
  head: () => ({
    meta: [
      { title: "Anime — AniVell" },
      { name: "description", content: "Sinopsis, géneros, temporadas y todos los episodios del anime." },
      { property: "og:title", content: "Anime — AniVell" },
      { property: "og:description", content: "Sinopsis, géneros, temporadas y todos los episodios del anime." },
      { property: "og:type", content: "video.tv_show" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  // Client-only, non-blocking: starts the request on link intent so the page opens filled.
  loader: ({ context, params }) => { if (typeof window !== "undefined") void context.queryClient.prefetchQuery(animeQuery(params.slug)); },
  component: AnimePage,
});

function AnimePage() {
  const qc = useQueryClient();
  const { slug } = Route.useParams();
  const router = useRouter();
  const q = useQuery(animeQuery(slug));
  const { favorites, history } = useCollection();
  const [find, setFind] = useState("");
  const [desc, setDesc] = useState(false);
  const eps = useMemo(() => {
    const list = [...(q.data?.episodes ?? [])].sort((a, b) => a.number - b.number);
    const f = find.trim().toLowerCase();
    return f ? list.filter((e) => String(e.number) === f || (e.title ?? "").toLowerCase().includes(f)) : list;
  }, [q.data, find]);

  const back = (
    <button type="button" className="ax-back" aria-label="Atrás" onClick={() => (window.history.length > 1 ? router.history.back() : router.navigate({ to: "/" }))}>
      <ChevronLeft strokeWidth={2.6} />
    </button>
  );
  if (q.isPending) return (
    <VideoShell>{back}<Skel className="ax-skel-banner" /><Skel className="ax-skel-line" /><Skel className="ax-skel-line" /><Skel className="ax-skel-block" /></VideoShell>
  );
  if (q.isError) return <VideoShell>{back}<div className="ax-pad-top"><AxError error={q.error} onRetry={() => q.refetch()} /></div></VideoShell>;

  const a = q.data;
  const fav = favorites.some((f) => f.anilistId === a.anilistId);
  const last = history[String(a.anilistId)];
  const first = eps[0]?.number ?? 1;
  const startEp = last?.episode ?? first;
  return (
    <VideoShell>
      {back}
      <WarmEpisode slug={slug} anilistId={a.anilistId} episode={startEp} />
      <section className="ax-detail-head">
        {a.banner ? <img className="ax-detail-banner" src={a.banner} alt="" referrerPolicy="no-referrer" /> : <div className="ax-detail-banner" />}
        <div className="ax-detail-shade" />
        <div className="ax-detail-main">
          <span className="ax-detail-poster"><Cover src={a.cover} alt={a.title} /></span>
          <div>
            <h1 className="ax-detail-title">{a.title}</h1>
            <p className="ax-detail-meta">
              {[a.type, a.year, a.seasons ? `${a.seasons} temporada${a.seasons > 1 ? "s" : ""}` : null, `${a.episodes.length} episodios`].filter(Boolean).join(" · ")}
            </p>
            <span className="ax-status" data-s={a.status}>{STATUS_LABEL[a.status] ?? a.status}</span>
          </div>
        </div>
      </section>

      <div className="ax-detail-actions">
        {a.episodes.length > 0 && (
          <Link to="/episodio/$slug/$anilistId/$episode" params={{ slug, anilistId: String(a.anilistId), episode: String(startEp) }} className="hx-btn hx-btn-main">
            <Play fill="currentColor" strokeWidth={0} />{last ? `Continuar ep. ${last.episode}` : "Ver episodio 1"}
          </Link>
        )}
        <button type="button" className="hx-btn hx-btn-glass ax-fav" data-on={fav} aria-pressed={fav} onClick={() => toggleSaved({ slug, anilistId: a.anilistId, title: a.title, cover: a.cover })}>
          <Heart fill={fav ? "currentColor" : "none"} />{fav ? "En favoritos" : "Favorito"}
        </button>
      </div>

      {a.genres?.length ? <div className="ax-genres">{a.genres.map((g) => <span key={g}>{g}</span>)}</div> : null}
      {a.next_airing_episode && (
        <p className="ax-next-air">Episodio {a.next_airing_episode.episode} · {new Date(a.next_airing_episode.airingAt * 1000).toLocaleString("es-HN", { weekday: "long", hour: "numeric", minute: "2-digit" })}</p>
      )}
      {a.synopsis && (
        <p className="ax-synopsis" data-open={desc} onClick={() => setDesc((v) => !v)}>{a.synopsis.replace(/<[^>]+>/g, "")}</p>
      )}

      <section className="ax-section">
        <div className="ax-eps-head">
          <h2 className="home-row-title">Episodios</h2>
          <label className="ax-eps-find"><Search aria-hidden="true" /><input type="search" inputMode="search" placeholder="Buscar" value={find} onChange={(e) => setFind(e.target.value)} /></label>
        </div>
        {eps.length ? (
          <div className="ax-eps">
            {eps.map((e) => {
              const isLast = last?.episode === e.number;
              return (
                <Link key={e.number} to="/episodio/$slug/$anilistId/$episode" params={{ slug, anilistId: String(a.anilistId), episode: String(e.number) }} className="ax-ep-row" data-last={isLast} onPointerDown={() => void qc.prefetchQuery(nativeQuery(slug, a.anilistId, e.number))}>
                  <span className="ax-ep-row-img"><Cover src={e.image || a.banner || a.cover} alt="" /><b>{e.number}</b></span>
                  <span className="ax-ep-row-copy">
                    <small>Episodio {e.number}{e.hasDub ? " · Doblado" : ""}</small>
                    <strong>{e.title || `Episodio ${e.number}`}</strong>
                  </span>
                </Link>
              );
            })}
          </div>
        ) : <p className="catalog-note">{a.episodes.length ? "Ningún episodio coincide." : "Aún no hay episodios disponibles."}</p>}
      </section>

      <SeasonList slug={slug} />

      {a.related?.length ? (
        <section className="home-row ax-row">
          <h2 className="home-row-title">Relacionados</h2>
          <div className="home-row-scroll">
            {a.related.map((r) => (
              <Link key={r.anilistId} to="/anime/$slug" params={{ slug: r.slug }} className="ax-poster">
                <span className="ax-poster-img"><Cover src={r.cover} alt={r.title} /></span>
                <strong>{r.title}</strong>
                <small>{r.relation.replace(/_/g, " ").toLowerCase()}</small>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </VideoShell>
  );
}

/** Requests the play button's episode servers in the background so playback starts instantly. */
function WarmEpisode({ slug, anilistId, episode }: { slug: string; anilistId: number; episode: number }) {
  const qc = useQueryClient();
  useEffect(() => { void qc.prefetchQuery(nativeQuery(slug, anilistId, episode)); }, [qc, slug, anilistId, episode]);
  return null;
}
