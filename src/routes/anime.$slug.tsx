import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDownUp, Bookmark, ChevronDown, Share, Star } from "lucide-react";
import { VideoShell } from "@/components/video-shell";
import { Captions, Check, Mic, Play, Plus, Search, X } from "@/components/app-icons";
import { AxError, Cover, Skel } from "@/components/animex-ui";
import { animeQuery, STATUS_LABEL, type AnimeDetail } from "@/lib/animex";
import { localImage } from "@/lib/anime-images";
import { toggleSaved, useCollection } from "@/lib/animex-store";
import { nativeQuery } from "@/lib/zen-queries";
import { seasonsQuery } from "@/components/season-list";

export const Route = createFileRoute("/anime/$slug")({
  validateSearch: (s: Record<string, unknown>): { tab?: "similar" } => (s["tab"] === "similar" ? { tab: "similar" } : {}),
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
  const { slug } = Route.useParams();
  const router = useRouter();
  const q = useQuery(animeQuery(slug));
  const close = () => (window.history.length > 1 ? router.history.back() : void router.navigate({ to: "/" }));
  const closeBtn = <button type="button" className="ad-round" aria-label="Cerrar" onClick={close}><X strokeWidth={2.4} /></button>;
  if (q.isPending) return (
    <VideoShell><div className="ad"><div className="ad-bar">{closeBtn}</div><Skel className="ad-skel-hero" /><Skel className="ax-skel-line" /><Skel className="ax-skel-line" /><Skel className="ax-skel-block" /></div></VideoShell>
  );
  if (q.isError) return <VideoShell><div className="ad"><div className="ad-bar" data-solid="true">{closeBtn}</div><div className="ax-pad-top"><AxError error={q.error} onRetry={() => q.refetch()} /></div></div></VideoShell>;
  return <VideoShell><Detail key={slug} slug={slug} a={q.data} closeBtn={closeBtn} /></VideoShell>;
}

const plain = (html: string) => html.replace(/<[^>]+>/g, "").trim();

function Detail({ slug, a, closeBtn }: { slug: string; a: AnimeDetail; closeBtn: ReactNode }) {
  const qc = useQueryClient();
  const navigate = Route.useNavigate();
  const { tab } = Route.useSearch();
  const { favorites, history } = useCollection();
  const seasons = useQuery(seasonsQuery(qc, slug)).data ?? [];
  const [find, setFind] = useState("");
  const [finding, setFinding] = useState(false);
  const [newest, setNewest] = useState(false);
  const [sheet, setSheet] = useState<"details" | "seasons" | null>(null);
  const [solid, setSolid] = useState(false);
  const [copied, setCopied] = useState(false);

  // The top bar turns solid and shows the title once the artwork has scrolled away.
  useEffect(() => {
    const on = () => setSolid(window.scrollY > window.innerHeight * 0.42);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  const eps = useMemo(() => {
    const list = [...a.episodes].sort((x, y) => (newest ? y.number - x.number : x.number - y.number));
    const f = find.trim().toLowerCase();
    return f ? list.filter((e) => String(e.number) === f || (e.title ?? "").toLowerCase().includes(f)) : list;
  }, [a.episodes, find, newest]);

  const saved = favorites.some((f) => f.anilistId === a.anilistId);
  const toggle = () => toggleSaved({ slug, anilistId: a.anilistId, title: a.title, cover: a.cover });
  const last = history[String(a.anilistId)];
  const first = a.episodes.reduce((m, e) => Math.min(m, e.number), Infinity);
  const startEp = last?.episode ?? (Number.isFinite(first) ? first : 1);
  const hasDub = a.episodes.some((e) => e.hasDub);
  const hasSub = a.episodes.some((e) => e.hasSub ?? true);
  const synopsis = a.synopsis ? plain(a.synopsis) : "";
  const stars = typeof a.rating === "number" && a.rating > 0 ? (a.rating > 10 ? a.rating / 20 : a.rating / 2) : null;
  const seasonIdx = seasons.findIndex((s) => s.slug === slug);
  const seasonLabel = seasons.length > 1 && seasonIdx >= 0 ? `Temporada ${seasonIdx + 1}` : "Temporada 1";
  const length = [a.seasons ? `${a.seasons} temporada${a.seasons > 1 ? "s" : ""}` : null, `${a.episodes.length} episodio${a.episodes.length === 1 ? "" : "s"}`].filter(Boolean).join(", ");
  const cover = localImage(a.cover);
  const banner = localImage(a.banner ?? null);

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: a.title, url: window.location.href });
      else { await navigator.clipboard.writeText(window.location.href); setCopied(true); window.setTimeout(() => setCopied(false), 2000); }
    } catch { /* A canceled share changes nothing. */ }
  };
  const setTab = (t: "episodes" | "similar") => void navigate({ to: ".", search: t === "similar" ? { tab: "similar" } : {}, replace: true, resetScroll: false });

  return (
    <div className="ad">
      <WarmEpisode slug={slug} anilistId={a.anilistId} episode={startEp} />
      <div className="ad-bar" data-solid={solid}>
        {closeBtn}
        <p className="ad-bar-title" aria-hidden={!solid}>{a.title}</p>
        <button type="button" className="ad-round" aria-label="Compartir" onClick={() => void share()}><Share /></button>
      </div>

      <section className="ad-hero">
        {cover || banner ? (
          <picture>
            {banner && <source media="(min-width: 700px), (orientation: landscape)" srcSet={banner} />}
            <img src={cover ?? banner ?? undefined} alt="" fetchPriority="high" decoding="async" referrerPolicy="no-referrer" />
          </picture>
        ) : null}
        <div className="ad-hero-shade" />
      </section>

      <header className="ad-head">
        <h1 className="ad-title">{a.title}</h1>
        <p className="ad-meta">
          {a.type && <span className="ad-tag">{a.type}</span>}
          {a.year && <span>{a.year}</span>}
          {hasDub && <span className="ad-lang">Dob<Mic aria-hidden="true" /></span>}
          {hasSub && <span className="ad-lang">Sub<Captions aria-hidden="true" /></span>}
          {a.genres?.length ? <span className="ad-meta-genres">{a.genres.join(", ")}</span> : null}
        </p>
        {stars != null && (
          <p className="ad-rating" aria-label={`Valoración media ${stars.toFixed(1)} de 5`}>
            <span className="ad-stars" aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <Star key={n} data-on={stars >= n - 0.5} fill="currentColor" strokeWidth={0} />)}</span>
            <span className="ad-rating-text">Media: <b>{stars.toFixed(1)}</b></span>
          </p>
        )}
        <div className="ad-actions">
          <button type="button" aria-pressed={saved} onClick={toggle}>{saved ? <Check /> : <Plus />}<span>{saved ? "En mi lista" : "Mi Lista"}</span></button>
          <button type="button" onClick={() => void share()}><Share /><span>{copied ? "Enlace copiado" : "Compartir"}</span></button>
        </div>
        {synopsis && <p className="ad-synopsis">{synopsis}</p>}
        <button type="button" className="ad-more" onClick={() => setSheet("details")}>Más Detalles</button>
      </header>

      <div className="ad-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab !== "similar"} onClick={() => setTab("episodes")}>Episodios</button>
        <button type="button" role="tab" aria-selected={tab === "similar"} onClick={() => setTab("similar")}>Contenido Similar A Este</button>
      </div>

      {tab === "similar" ? (
        a.related?.length ? (
          <div className="ax-grid ad-similar">
            {a.related.map((r) => (
              <Link key={r.anilistId} to="/anime/$slug" params={{ slug: r.slug }} className="ax-poster">
                <span className="ax-poster-img"><Cover src={r.cover} alt={r.title} /></span>
                <strong>{r.title}</strong>
                <small>{r.relation.replace(/_/g, " ").toLowerCase()}</small>
              </Link>
            ))}
          </div>
        ) : <p className="catalog-note">No hay contenido similar para este anime.</p>
      ) : (
        <section>
          {seasons.length > 1 ? (
            <button type="button" className="ad-season" onClick={() => setSheet("seasons")} aria-haspopup="dialog"><ChevronDown aria-hidden="true" /><span>{seasonLabel}</span><small>{seasons.length} temporadas</small></button>
          ) : <div className="ad-season"><span>{seasonLabel}</span><small>{a.episodes.length} episodios</small></div>}
          <div className="ad-tools">
            <button type="button" className="ad-tool" aria-pressed={newest} aria-label={newest ? "Ordenar del primero al último" : "Ordenar del último al primero"} onClick={() => setNewest((v) => !v)}><ArrowDownUp /></button>
            <button type="button" className="ad-tool" aria-pressed={finding} aria-label="Buscar episodio" onClick={() => { setFinding((v) => !v); setFind(""); }}><Search /></button>
            {finding
              ? <input className="ad-find" type="search" inputMode="search" autoFocus placeholder="Número o título" aria-label="Buscar episodio" value={find} onChange={(e) => setFind(e.target.value)} />
              : <span className="ad-tools-note">{newest ? "Más recientes primero" : "Desde el primero"}</span>}
          </div>
          {eps.length ? (
            <div className="ad-eps">
              {eps.map((e) => (
                <Link key={e.number} to="/episodio/$slug/$anilistId/$episode" params={{ slug, anilistId: String(a.anilistId), episode: String(e.number) }} className="ad-ep" data-last={last?.episode === e.number} onPointerDown={() => void qc.prefetchQuery(nativeQuery(slug, a.anilistId, e.number))}>
                  <span className="ad-ep-img"><Cover src={e.image || a.banner || a.cover} alt="" /><i aria-hidden="true"><Play fill="currentColor" strokeWidth={0} /></i></span>
                  <span className="ad-ep-copy">
                    <strong>{e.number}. {e.title || `Episodio ${e.number}`}</strong>
                    <span className="ad-ep-langs">
                      {e.hasDub && <span className="ad-lang">Dob<Mic aria-hidden="true" /></span>}
                      {(e.hasSub ?? true) && <span className="ad-lang">Sub<Captions aria-hidden="true" /></span>}
                      {last?.episode === e.number && <em>Viendo</em>}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          ) : <p className="catalog-note">{a.episodes.length ? "Ningún episodio coincide." : "Aún no hay episodios disponibles."}</p>}
        </section>
      )}

      <div className="ad-cta">
        {a.episodes.length > 0 && (
          <Link to="/episodio/$slug/$anilistId/$episode" params={{ slug, anilistId: String(a.anilistId), episode: String(startEp) }} className="ad-cta-main">
            <Play />{last ? `Continuar E${last.episode}` : `Comenzar A Ver E${startEp}`}
          </Link>
        )}
        <button type="button" className="ad-cta-save" aria-pressed={saved} aria-label={saved ? "Quitar de mi lista" : "Guardar en mi lista"} onClick={toggle}><Bookmark fill={saved ? "currentColor" : "none"} /></button>
      </div>

      {sheet === "details" && (
        <Sheet label={a.title} onClose={() => setSheet(null)}>
          <div className="ad-sheet-body">
            <h2 className="ad-sheet-title">{a.title}</h2>
            {synopsis && <p className="ad-sheet-text">{synopsis}</p>}
            <dl className="ad-facts">
              <div><dt>Estado</dt><dd>{STATUS_LABEL[a.status] ?? a.status}</dd></div>
              <div><dt>Duración</dt><dd>{length}</dd></div>
              {(hasSub || hasDub) && <div><dt>Idiomas</dt><dd>{[hasSub && "Subtitulado", hasDub && "Doblado"].filter(Boolean).join(", ")}</dd></div>}
              {a.genres?.length ? <div><dt>Géneros</dt><dd>{a.genres.join(", ")}</dd></div> : null}
              {(a.type || a.year) && <div><dt>Formato</dt><dd>{[a.type, a.year].filter(Boolean).join(" · ")}</dd></div>}
              {a.next_airing_episode && <div><dt>Próximo episodio</dt><dd className="ad-cap">Episodio {a.next_airing_episode.episode} · {new Date(a.next_airing_episode.airingAt * 1000).toLocaleString("es-HN", { weekday: "long", hour: "numeric", minute: "2-digit" })}</dd></div>}
            </dl>
          </div>
        </Sheet>
      )}
      {sheet === "seasons" && (
        <Sheet label="Temporadas" heading="Temporadas" onClose={() => setSheet(null)}>
          <div className="ad-season-list">
            {seasons.map((s, i) => (
              <Link key={s.anilistId} to="/anime/$slug" params={{ slug: s.slug }} replace className="ad-season-row" aria-current={s.slug === slug ? "true" : undefined} onClick={() => setSheet(null)}>
                <span><strong>Temporada {i + 1}</strong><small>{s.title}</small></span>
                <b>{s.episodes} episodios</b>
              </Link>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** Full-screen sheet that locks page scroll and closes with its ✕ or Escape. */
function Sheet({ label, heading, onClose, children }: { label: string; heading?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", key); };
  }, [onClose]);
  return (
    <div className="ad-sheet" role="dialog" aria-modal="true" aria-label={label}>
      <div className="ad-sheet-bar" data-line={!!heading}>
        <button type="button" className="ad-round" aria-label="Cerrar" autoFocus onClick={onClose}><X strokeWidth={2.4} /></button>
        {heading && <h2>{heading}</h2>}
      </div>
      <div className="ad-sheet-scroll">{children}</div>
    </div>
  );
}

/** Requests the play button's episode servers in the background so playback starts instantly. */
function WarmEpisode({ slug, anilistId, episode }: { slug: string; anilistId: number; episode: number }) {
  const qc = useQueryClient();
  useEffect(() => { void qc.prefetchQuery(nativeQuery(slug, anilistId, episode)); }, [qc, slug, anilistId, episode]);
  return null;
}
