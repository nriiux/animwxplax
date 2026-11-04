import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { VideoShell } from "@/components/video-shell";
import { ChevronRight, Info, Play } from "@/components/app-icons";
import { AxError, AxRow, Cover, PosterCard, PullIndicator, Skel, SkelRow, usePullToRefresh } from "@/components/animex-ui";
import { latestQuery, listQuery, STATUS_LABEL, type MediaItem } from "@/lib/animex";

const DESC = "AniVell is a modern anime platform crafted by Marlon, built with a clean design, smooth experience, and a passion for discovering great stories.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AniVell" },
      { name: "description", content: DESC },
      { property: "og:title", content: "AniVell" },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://animexwo.vercel.app/" },
      { property: "og:image", content: "https://animexwo.vercel.app/og-cover.jpg" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "https://animexwo.vercel.app/og-cover.jpg" },
    ],
  }),
  component: Index,
});

function Index() {
  const qc = useQueryClient();
  const refresh = useCallback(() => qc.refetchQueries({ queryKey: ["animex"], type: "active" }), [qc]);
  const { pull, busy } = usePullToRefresh(refresh);
  return (
    <VideoShell>
      <PullIndicator pull={pull} busy={busy} />
      <TrendingHero />
      <LatestRow />
      <PopularRow />
      <TopRatedRow />
    </VideoShell>
  );
}

function TrendingHero() {
  const q = useQuery(listQuery("trending"));
  const navigate = useNavigate();
  const [i, setI] = useState(0);
  const slides = q.data ?? [];
  useEffect(() => {
    if (slides.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % slides.length), 5000);
    return () => clearInterval(t);
  }, [slides.length, i]);
  if (q.isPending) return <section className="hx ax-hero-skel" aria-busy="true"><Skel className="ax-skel-hero" /></section>;
  if (q.isError) return <div className="ax-pad-top"><AxError error={q.error} onRetry={() => q.refetch()} /></div>;
  if (!slides.length) return null;
  const cur = slides[Math.min(i, slides.length - 1)]!;
  const open = (m: MediaItem) => navigate({ to: "/anime/$slug", params: { slug: m.slug } });
  return (
    <section className="hx ax-hero" aria-label="Tendencias" onClick={() => open(cur)} role="link" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && open(cur)}>
      {slides.map((x, n) => (
        <picture key={x.anilistId}>
          {x.banner && <source media="(min-width: 768px)" srcSet={x.banner} />}
          <img src={x.hdCover || x.cover} alt="" decoding="async" referrerPolicy="no-referrer" fetchPriority={n === 0 ? "high" : "low"} data-on={n === i} className="hx-img" />
        </picture>
      ))}
      <div className="hx-shade" />
      <div className="hx-body" key={cur.anilistId}>
        <div className="hx-tags">
          <span className="hx-badge">Tendencia #{i + 1}</span>
          <span className="hx-meta-soft">{[cur.type, cur.status ? STATUS_LABEL[cur.status] ?? cur.status : null, cur.year].filter(Boolean).join(" · ")}</span>
        </div>
        <h2 className="hx-title">{cur.title}</h2>
        {cur.synopsis && <p className="hx-desc">{cur.synopsis}</p>}
        <div className="hx-actions">
          <Link to="/anime/$slug" params={{ slug: cur.slug }} className="hx-btn hx-btn-main" onClick={(e) => e.stopPropagation()}><Play fill="currentColor" strokeWidth={0} />Ver ahora</Link>
          <Link to="/anime/$slug" params={{ slug: cur.slug }} className="hx-btn hx-btn-glass" onClick={(e) => e.stopPropagation()}><Info strokeWidth={2.2} />Más info</Link>
        </div>
      </div>
      {slides.length > 1 && (
        <button type="button" className="hx-next" aria-label="Siguiente" onClick={(e) => { e.stopPropagation(); setI((v) => (v + 1) % slides.length); }}>
          <ChevronRight strokeWidth={2.6} />
        </button>
      )}
      <div className="hx-dots">
        {slides.map((x, n) => (
          <button key={x.anilistId} type="button" aria-label={x.title} data-on={n === i} onClick={(e) => { e.stopPropagation(); setI(n); }} />
        ))}
      </div>
    </section>
  );
}

function LatestRow() {
  const q = useQuery(latestQuery);
  return (
    <AxRow title="Últimos episodios">
      {q.isPending ? <SkelRow kind="wide" n={3} /> : q.isError ? <AxError error={q.error} onRetry={() => q.refetch()} /> : (
        <div className="home-row-scroll">
          {q.data.map((e) => (
            <Link key={`${e.anilistId}-${e.episode}`} to="/episodio/$slug/$anilistId/$episode" params={{ slug: e.slug, anilistId: String(e.anilistId), episode: String(e.episode) }} className="ax-ep-card">
              <span className="ax-ep-thumb">
                {e.banner ? <Cover src={e.banner} fallback={e.hdCover || e.cover} alt="" /> : (
                  <>
                    <span className="ax-ep-blur" aria-hidden="true" style={{ backgroundImage: `url("${e.hdCover || e.cover}")` }} />
                    <Cover src={e.hdCover || e.thumbnail || e.cover} fallback={e.cover} alt="" />
                  </>
                )}
                <span className="ax-ep-play"><Play fill="currentColor" strokeWidth={0} /></span>
                <span className="ax-ep-badges">
                  {e.hasSub && <b>SUB</b>}
                  {e.hasDub && <b>DUB</b>}
                </span>
              </span>
              <strong>{e.animeTitle}</strong>
              <small>Episodio {e.episode}{e.timeAgo ? ` · ${e.timeAgo}` : ""}</small>
            </Link>
          ))}
        </div>
      )}
    </AxRow>
  );
}

function PopularRow() {
  const q = useQuery(listQuery("popular"));
  return (
    <AxRow title="Más populares">
      {q.isPending ? <SkelRow /> : q.isError ? <AxError error={q.error} onRetry={() => q.refetch()} /> : (
        <div className="home-row-scroll">{q.data.map((m) => <PosterCard key={m.anilistId} m={m} />)}</div>
      )}
    </AxRow>
  );
}

function TopRatedRow() {
  const q = useQuery(listQuery("top-rated"));
  return (
    <AxRow title="Mejor valorados">
      {q.isPending ? <SkelRow /> : q.isError ? <AxError error={q.error} onRetry={() => q.refetch()} /> : (
        <div className="home-row-scroll">{q.data.map((m, n) => <PosterCard key={m.anilistId} m={m} rank={n + 1} />)}</div>
      )}
    </AxRow>
  );
}
