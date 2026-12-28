import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Film, RefreshCw } from "@/components/app-icons";
import type { MediaItem } from "@/lib/animex";
import { MoreHorizontal, Bookmark } from "lucide-react";
import { toggleSaved, useCollection } from "@/lib/animex-store";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { localImage, staticAnime } from "@/lib/anime-images";

export function errorText(e: unknown) {
  return e instanceof Error && e.message ? e.message : "No se pudo cargar el contenido.";
}

export function AxError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="ax-error" role="alert">
      <AlertCircle aria-hidden="true" />
      <p>{errorText(error)}</p>
      {onRetry && <button type="button" onClick={onRetry}><RefreshCw aria-hidden="true" />Reintentar</button>}
    </div>
  );
}

export function Skel({ className }: { className?: string }) {
  return <div className={`ax-skel ${className ?? ""}`} aria-hidden="true" />;
}

export function SkelRow({ kind = "poster", n = 6 }: { kind?: "poster" | "wide"; n?: number }) {
  return (
    <div className="home-row-scroll" aria-busy="true">
      {Array.from({ length: n }, (_, i) => <Skel key={i} className={kind === "wide" ? "ax-skel-wide" : "ax-skel-poster"} />)}
    </div>
  );
}

export function SkelGrid({ n = 9 }: { n?: number }) {
  return (
    <div className="ax-grid" aria-busy="true">
      {Array.from({ length: n }, (_, i) => <div key={i}><Skel className="ax-skel-cell" /><Skel className="ax-skel-line" /></div>)}
    </div>
  );
}

export function Cover({ src, alt, fallback, id }: { src?: string | null | undefined; alt: string; fallback?: string | null | undefined; id?: number | string | undefined }) {
  const [bad, setBad] = useState(0);
  // HD cover first; if it fails, the API's own cover; then the placeholder.
  // The file stored for this anime wins over any remote address, so a changed source URL never goes back to the network.
  const stored = id != null && bad === 0 ? staticAnime(id)?.cover : undefined;
  const url = stored ?? localImage(bad === 0 ? src || fallback : bad === 1 && fallback && fallback !== src ? fallback : null);
  if (!url) return <span className="ax-cover-empty"><Film aria-hidden="true" /></span>;
  return <img key={url} src={url} alt={alt} loading="eager" decoding="async" fetchPriority="low" referrerPolicy="no-referrer" onError={() => setBad((b) => b + 1)} />;
}

export function PosterCard({ m, rank }: { m: MediaItem; rank?: number }) {
  const saved = useCollection().favorites.some(f => f.anilistId === m.anilistId);
  return (
    <div className="ax-poster-wrap"><Link to="/anime/$slug" params={{ slug: m.slug }} className="ax-poster">
      <span className="ax-poster-img">
        <Cover id={m.anilistId} src={m.hdCover || m.cover} fallback={m.cover} alt={m.title} />
        {typeof m.score === "number" && <span className="ax-score">{m.score}%</span>}
        {rank != null && <span className="ax-rank">{rank}</span>}
      </span>
      <strong>{m.title}</strong>
    </Link>
    <div className="ax-card-meta"><small>{[m.year, m.type].filter(Boolean).join(" · ")}</small>
      <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="ax-card-options" aria-label={`Opciones de ${m.title}`}><MoreHorizontal/></button></DropdownMenuTrigger>
        <DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => toggleSaved({slug:m.slug,anilistId:m.anilistId,title:m.title,cover:m.cover})}><Bookmark/>{saved ? "Quitar de mi lista" : "Añadir a mi lista"}</DropdownMenuItem><DropdownMenuItem asChild><Link to="/anime/$slug" params={{slug:m.slug}}>Ver detalles</Link></DropdownMenuItem></DropdownMenuContent>
      </DropdownMenu>
    </div></div>
  );
}

export function AxRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="home-row ax-row">
      <h2 className="home-row-title">{title}</h2>
      {children}
    </section>
  );
}

export function AnimeGrid({ items }: { items: MediaItem[] }) {
  return <div className="ax-grid">{items.map((m) => <PosterCard key={`${m.anilistId}-${m.slug}`} m={m} />)}</div>;
}

/** Loads the next page when the sentinel scrolls into view (infinite pagination). */
export function LoadMore({ onMore, active, loading }: { onMore: () => void; active: boolean; loading: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting && !loading) onMore(); }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [active, loading, onMore]);
  if (!active) return null;
  return <div ref={ref} className="ax-more">{loading && <span className="ax-spinner" aria-label="Cargando" />}</div>;
}

/** Pull-to-refresh for the whole screen: drag down from the top to reload. */
export function usePullToRefresh(onRefresh: () => Promise<unknown>) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let start: number | null = null;
    let dist = 0;
    const down = (e: TouchEvent) => { start = window.scrollY <= 0 && !busy ? e.touches[0]!.clientY : null; dist = 0; };
    const move = (e: TouchEvent) => {
      if (start == null) return;
      dist = Math.max(0, e.touches[0]!.clientY - start);
      if (window.scrollY > 0) { start = null; setPull(0); return; }
      setPull(Math.min(110, dist * 0.5));
    };
    const up = () => {
      if (start == null) return;
      start = null;
      if (dist * 0.5 >= 70) {
        setBusy(true); setPull(56);
        void onRefresh().finally(() => { setBusy(false); setPull(0); });
      } else setPull(0);
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
    };
  }, [onRefresh, busy]);
  return { pull, busy };
}

export function PullIndicator({ pull, busy }: { pull: number; busy: boolean }) {
  if (!pull && !busy) return null;
  return (
    <div className="ax-pull" style={{ height: pull }} aria-live="polite">
      <span className={busy ? "ax-spinner" : "ax-pull-icon"} style={busy ? undefined : { transform: `rotate(${pull * 3}deg)`, opacity: Math.min(1, pull / 70) }}>
        {!busy && <RefreshCw aria-hidden="true" />}
      </span>
    </div>
  );
}
