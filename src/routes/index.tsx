import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { VideoShell } from "@/components/video-shell";
import { Bookmark, Pause } from "lucide-react";
import { Heart, Play, Search } from "@/components/app-icons";
import { Button } from "@/components/ui/button";
import { toggleSaved, useCollection } from "@/lib/animex-store";
import { animeCover, animeBanner } from "@/lib/anime-images";
import { AxError, AxRow, Cover, PosterCard, PullIndicator, Skel, SkelRow, usePullToRefresh } from "@/components/animex-ui";
import { animeQuery, latestEpisodeImage, latestQuery, listQuery, STATUS_LABEL, type MediaItem } from "@/lib/animex";
import { nativeQuery } from "@/lib/zen-queries";
import shareImage from "@/assets/anivell-social.jpg.asset.json";

const DESC = "随时畅享你最喜爱的动漫。探索精彩的动漫剧集、电影和各种类型，尽在一个平台。为每一位动漫爱好者打造流畅舒适的观影体验。尽情享受属于你的动漫世界！";
const SHARE_IMAGE = `https://animwxplax.lovable.app${shareImage.url}`;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AniVell" },
      { name: "description", content: DESC },
      { property: "og:title", content: "AniVell" },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { property: "og:image", content: SHARE_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "AniVell — Part of me" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: SHARE_IMAGE },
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
      <ClientOnly fallback={<section className="hx ax-hero-skel" aria-busy="true"><Skel className="ax-skel-hero" /></section>}>
      <TrendingHero />
      <LatestRow />
      <PopularRow />
      <FeaturedPick />
      <ThemeRow genre="Action" title="Comienza tu misión: aventuras y batallas" />
      <ThemeRow genre="Comedy" title="Un momento para reír" />
      <TopRatedRow />
      </ClientOnly>
    </VideoShell>
  );
}

function TrendingHero() {
  const q = useQuery(listQuery("trending"));
  const collection = useCollection();
  const [i, setI] = useState(0);
  const [rotating, setRotating] = useState(false);
  useEffect(() => setRotating(!window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  const slides = q.data ?? [];
  useEffect(() => {
    if (!rotating || slides.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % slides.length), 5000);
    return () => clearInterval(t);
  }, [slides.length, rotating]);
  if (q.isPending) return <section className="hx ax-hero-skel" aria-busy="true"><Skel className="ax-skel-hero" /></section>;
  if (q.isError) return <div className="ax-pad-top"><AxError error={q.error} onRetry={() => q.refetch()} /></div>;
  if (!slides.length) return null;
  const cur = slides[Math.min(i, slides.length - 1)];
  if (!cur) return null;
  const saved = collection.favorites.some((anime) => anime.anilistId === cur.anilistId);
  return (
    <section className="hx ax-hero hx-cinema" aria-label="Tendencias">
      {slides.map((x, n) => (
        <picture key={x.anilistId}>
          {animeBanner(x.anilistId, x.banner) && <source media="(min-width: 768px)" srcSet={animeBanner(x.anilistId, x.banner) ?? undefined} />}
          <img src={animeCover(x.anilistId, x.hdCover || x.cover)} alt="" decoding="async" referrerPolicy="no-referrer" fetchPriority={n === 0 ? "high" : "low"} data-on={n === i} className="hx-img" />
        </picture>
      ))}
      <div className="hx-shade" />
      <div className="hx-masthead"><span className="hx-brand">AniVell<span /></span><Button asChild variant="ghost" size="icon" className="hx-search"><Link to="/buscar" aria-label="Buscar anime"><Search /></Link></Button></div>
      <div className="hx-body" key={cur.anilistId}>
        <h2 className="hx-title">{cur.title}</h2>
        <div className="hx-tags">
          <span className="hx-meta-soft">{[cur.type, cur.year, cur.status ? STATUS_LABEL[cur.status] ?? cur.status : null].filter(Boolean).join(" · ")}{cur.genres?.length ? ` · ${cur.genres.slice(0, 3).join(", ")}` : ""}</span>
        </div>
        {cur.synopsis && <p className="hx-desc">{cur.synopsis}</p>}
        <div className="hx-actions">
          <Button asChild className="hx-btn hx-btn-main"><Link to="/anime/$slug" params={{ slug: cur.slug }}><Play strokeWidth={2} />Comenzar a ver</Link></Button>
          <Button variant="outline" size="icon" className="hx-save" aria-label={saved ? "Quitar de colección" : "Guardar en colección"} aria-pressed={saved} onClick={() => toggleSaved({ slug: cur.slug, anilistId: cur.anilistId, title: cur.title, cover: animeCover(cur.anilistId, cur.cover) })}><Heart fill={saved ? "currentColor" : "none"} /></Button>
        </div>
      </div>
      <button type="button" className="hx-rotation" aria-label={rotating ? "Pausar destacados" : "Reanudar destacados"} onClick={() => setRotating(v => !v)}>{rotating ? <Pause/> : <Play/>}</button>
      <div className="hx-dots">
        {slides.map((x, n) => (
          <Button variant="ghost" key={x.anilistId} type="button" aria-label={`Mostrar ${x.title}`} aria-pressed={n === i} data-on={n === i} onClick={() => {setI(n);setRotating(false);}}><span /></Button>
        ))}
      </div>
    </section>
  );
}

function LatestRow() {
  const q = useQuery(latestQuery);
  const qc = useQueryClient();
  const warm = (e: { slug: string; anilistId: number; episode: number }) => void qc.prefetchQuery(nativeQuery(e.slug, e.anilistId, e.episode));
  // Prepare the first visible chapters in the background so tapping one starts right away.
  useEffect(() => {
    if (!q.data) return;
    const t = window.setTimeout(() => q.data.slice(0, 6).forEach(warm), 1200);
    return () => window.clearTimeout(t);
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <AxRow title="Últimos episodios">
      {q.isPending ? <SkelRow kind="wide" n={3} /> : q.isError ? <AxError error={q.error} onRetry={() => q.refetch()} /> : (
        <div className="home-row-scroll">
          {q.data.map((e) => (
            <Link key={`${e.anilistId}-${e.episode}`} to="/episodio/$slug/$anilistId/$episode" params={{ slug: e.slug, anilistId: String(e.anilistId), episode: String(e.episode) }} className="ax-ep-card" onPointerDown={() => warm(e)}>
              <span className="ax-ep-thumb">
                <Cover src={latestEpisodeImage(e)} fallback={e.cover || e.thumbnail} alt="" />
                <span className="ax-ep-badges">
                  {e.hasSub && <b>SUB</b>}
                  {e.hasDub && <b>DUB</b>}
                </span>
                <span className="ax-ep-num">EP {e.episode}</span>
              </span>
              <strong>{e.animeTitle}</strong>
              <small>{e.timeAgo || `Episodio ${e.episode}`}</small>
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

function FeaturedPick() {
  const q = useQuery(listQuery("trending"));
  const m = q.data?.[1] ?? q.data?.[0];
  return m ? <FeaturedAnime m={m}/> : null;
}
function FeaturedAnime({m}:{m:MediaItem}) {
  const q = useQuery(animeQuery(m.slug));
  const collection = useCollection();
  const a = q.data;
  const saved = collection.favorites.some(f => f.anilistId === m.anilistId);
  const first = a?.episodes.reduce((min,e) => Math.min(min,e.number), Infinity);
  const ep = first != null && Number.isFinite(first) ? first : null;
  return <section className="home-feature" aria-label="Anime destacado">
    <img src={animeBanner(m.anilistId,m.banner) || animeCover(m.anilistId,m.cover)} alt={m.title} loading="lazy" width="960" height="540"/>
    <h2>{m.title}</h2><small>{[m.type,m.year,...(m.genres ?? []).slice(0,2)].filter(Boolean).join(" · ")}</small>
    {(a?.synopsis || m.synopsis) && <p>{(a?.synopsis || m.synopsis)?.replace(/<[^>]+>/g,"")}</p>}
    <div className="home-feature-actions">{ep !== null ? <Link to="/episodio/$slug/$anilistId/$episode" params={{slug:m.slug,anilistId:String(m.anilistId),episode:String(ep)}}><Play/>Comenzar E{ep}</Link> : <Link to="/anime/$slug" params={{slug:m.slug}}>Ver episodios</Link>}
      <button type="button" aria-label={saved ? "Quitar destacado de mi lista" : "Guardar destacado en mi lista"} aria-pressed={saved} onClick={() => toggleSaved({slug:m.slug,anilistId:m.anilistId,title:m.title,cover:m.cover})}><Bookmark fill={saved ? "currentColor" : "none"}/></button>
    </div>
  </section>;
}
function ThemeRow({genre,title}:{genre:string;title:string}) {
  const q = useQuery(listQuery("popular"));
  const items = q.data?.filter(m => m.genres?.includes(genre));
  if(!items?.length) return null;
  return <AxRow title={title}><div className="home-row-scroll">{items.map(m => <PosterCard key={m.anilistId} m={m}/>)}</div></AxRow>;
}
