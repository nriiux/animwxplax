import { createFileRoute } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownWideNarrow, SlidersHorizontal, X, Search, Flame, Compass, Smile, HeartCrack, WandSparkles, Music, Heart, Orbit, Ghost, Trophy, Lightbulb, Calendar } from "lucide-react";
import { VideoShell } from "@/components/video-shell";
import { AnimeGrid, AxError, LoadMore, SkelGrid } from "@/components/animex-ui";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { filterInfinite, searchQuery } from "@/lib/animex";
import type { StaticAnime } from "@/lib/anime-images";
import images from "@/assets/anime-images.json";
import { orderExplore, addRecentSearch, sessionSearches, setSessionSearches } from "@/lib/explore";

export const Route = createFileRoute("/buscar")({
  validateSearch: (s: Record<string, unknown>): { tab?: string | undefined; genre?: string | undefined; order?: string | undefined; q?: string | undefined; year?: string | undefined; season?: string | undefined } => Object.fromEntries(['tab', 'genre', 'order', 'q', 'year', 'season'].flatMap(k => typeof s[k] === 'string' && s[k] ? [[k, s[k]]] : [])),
  head: () => ({ meta: [
    { title: "Explorar — AniVell" }, { name: "description", content: "Explora anime por género, descubre estrenos y encuentra tu próxima serie." },
    { property: "og:title", content: "Explorar — AniVell" }, { property: "og:description", content: "Explora anime por género, descubre estrenos y encuentra tu próxima serie." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: SearchPage,
});
const GENRES = [
  ['Action', 'Acción', Flame], ['Adventure', 'Aventura', Compass], ['Comedy', 'Comedia', Smile], ['Drama', 'Drama', HeartCrack], ['Fantasy', 'Fantasía', WandSparkles], ['Music', 'Musical', Music], ['Romance', 'Romance', Heart], ['Sci-Fi', 'Ciencia ficción', Orbit], ['Slice of Life', 'Recuentos de la vida', Calendar], ['Mystery', 'Misterio', Lightbulb], ['Sports', 'Deportes', Trophy], ['Supernatural', 'Sobrenatural', Ghost],
] as const;
const genreArtwork = (() => {
  const used = new Set<string>();
  const catalog = Object.values(images.byId) as StaticAnime[];
  return Object.fromEntries(GENRES.map(([genre]) => {
    const entry = catalog.find(m => m.genres?.includes(genre) && m.banner && !used.has(m.banner)) ?? catalog.find(m => m.genres?.includes(genre) && m.banner);
    if(entry?.banner) used.add(entry.banner);
    return [genre, entry?.banner];
  }));
})();
const ORDERS = [['popular', 'Popularidad'], ['newest', 'Novedades'], ['alphabetical', 'Alfabético']] as const;
function SearchPage() {
  const s = Route.useSearch();
  const navigate = Route.useNavigate();
  const patch = (values: typeof s) => void navigate({ to: '.', search: prev => ({ ...prev, ...values }), replace: true, resetScroll: false });
  const [searching, setSearching] = useState(!!s.q);
  const [draft, setDraft] = useState(s.q ?? '');
  const [recent, setRecent] = useState<string[]>([]);
  const [sheet, setSheet] = useState<'order' | 'filters' | null>(null);
  const [orderDraft, setOrderDraft] = useState(s.order ?? 'popular');
  const [yearDraft, setYearDraft] = useState(s.year ?? '');
  const [seasonDraft, setSeasonDraft] = useState(s.season ?? '');
  useEffect(() => setRecent(sessionSearches()), []);
  useEffect(() => setDraft(s.q ?? ''), [s.q]);
  useEffect(() => {
    if (!searching) return;
    const term = draft.trim().slice(0, 200);
    if (term === (s.q ?? '')) return;
    const timer = setTimeout(() => {
      void navigate({ to: '.', search: prev => ({ ...prev, q: term || undefined }), replace: true, resetScroll: false });
    }, 350);
    return () => clearTimeout(timer);
  }, [draft, searching, s.q, navigate]);
  const updateRecent = (items: string[]) => { setRecent(items); setSessionSearches(items); };
  const runSearch = (term: string) => { setDraft(term); patch({ q: term.trim() || undefined }); updateRecent(addRecentSearch(recent, term)); };
  const tab = s.tab ?? 'all';
  return <VideoShell><div className="ex-page">
    {searching ? <>
      <form className="ex-searchbar" role="search" onSubmit={e => { e.preventDefault(); runSearch(draft); }}>
        <label className="ex-input"><Search aria-hidden="true"/><input autoFocus type="search" aria-label="Buscar anime" placeholder="¿Qué te gustaría ver?" maxLength={200} value={draft} onChange={e => setDraft(e.target.value)} /></label>
        <button type="submit" aria-label="Buscar" disabled={draft.trim().length < 3}><Search aria-hidden="true"/></button>
        <button type="button" onClick={() => { setSearching(false); setDraft(''); patch({q: undefined}); }}>Cancelar</button>
      </form>
      {s.q ? <TextResults term={s.q}/> : <section className="ex-recent"><header><h2>Búsquedas recientes</h2><button type="button" onClick={() => updateRecent([])} disabled={!recent.length}>Borrar</button></header>
        {!recent.length && <p className="ex-note">Tus búsquedas de esta sesión aparecerán aquí.</p>}
        {recent.map(term => <div className="ex-recent-item" key={term}><button type="button" onClick={() => runSearch(term)}>{term}</button><button type="button" aria-label={`Eliminar búsqueda ${term}`} onClick={() => updateRecent(recent.filter(x => x !== term))}><X/></button></div>)}
      </section>}
    </> : <>
      <header className="ex-header"><h1>Explorar</h1><button type="button" className="ex-round" aria-label="Abrir búsqueda" onClick={() => setSearching(true)}><Search/></button></header>
      <div className="ex-tabs" role="tablist" aria-label="Explorar anime">{[['all','Todo el anime'],['airing','Simulcast'],['genres','Géneros de anime'],['music','Música']].map(([key, label]) => <button key={key} role="tab" type="button" aria-selected={tab === key} onClick={() => patch({ tab: key, genre: undefined })}>{label}</button>)}</div>
      {tab === 'genres' && !s.genre ? <div className="ex-genres">{GENRES.map(([key, label, Icon]) => {
        const image = genreArtwork[key];
        return <button type="button" key={key} className="ex-genre" onClick={() => patch({ genre: key })}>{image && <img src={image} alt="" loading="lazy" width="360" height="200"/>}<span><Icon aria-hidden="true"/>{label}</span></button>;
      })}</div> : <>
        <div className="ex-toolbar"><h2>{s.genre ? GENRES.find(g => g[0] === s.genre)?.[1] ?? s.genre : tab === 'airing' ? 'En emisión' : tab === 'music' ? 'Música' : ORDERS.find(o => o[0] === s.order)?.[1] ?? 'Popular'}</h2>
          {s.genre && <button type="button" className="ex-icon" aria-label="Volver a géneros" onClick={() => patch({genre: undefined})}><X/></button>}
          <button type="button" className="ex-icon" aria-label="Ordenar" onClick={() => {setOrderDraft(s.order ?? 'popular'); setSheet('order');}}><ArrowDownWideNarrow/></button>
          <button type="button" className="ex-icon" aria-label="Filtros" onClick={() => {setYearDraft(s.year ?? '');setSeasonDraft(s.season ?? '');setSheet('filters');}}><SlidersHorizontal/></button>
        </div>
        <Browse genre={tab === 'music' ? 'Music' : s.genre} airing={tab === 'airing'} year={s.year} season={s.season} order={s.order ?? 'popular'}/>
      </>}
    </>}
    <Sheet open={sheet !== null} onOpenChange={open => {if(!open) setSheet(null);}}><SheetContent side="bottom" className="ex-sheet"><SheetHeader><SheetTitle>{sheet === 'order' ? 'Ordenar' : 'Filtros'}</SheetTitle><SheetDescription>{sheet === 'order' ? 'Ordena los resultados cargados del catálogo.' : 'Encuentra anime por año y temporada.'}</SheetDescription></SheetHeader>
      {sheet === 'order' ? <><fieldset className="ex-order"><legend>Ordenar por</legend>{ORDERS.map(([value,label]) => <label key={value}><input type="radio" name="order" value={value} checked={orderDraft === value} onChange={() => setOrderDraft(value)}/>{label}</label>)}</fieldset><button type="button" className="ex-apply" onClick={() => {patch({order:orderDraft});setSheet(null);}}>Actualizar Orden</button></> : <><div className="ex-filter-form"><label>Año<select value={yearDraft} onChange={e => setYearDraft(e.target.value)}><option value="">Todos</option>{Array.from({length:30},(_,i) => 2027-i).map(y => <option key={y}>{y}</option>)}</select></label><label>Temporada<select value={seasonDraft} onChange={e => setSeasonDraft(e.target.value)}><option value="">Todas</option>{[['WINTER','Invierno'],['SPRING','Primavera'],['SUMMER','Verano'],['FALL','Otoño']].map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label></div><button type="button" className="ex-apply" onClick={() => {patch({year:yearDraft || undefined,season:seasonDraft || undefined});setSheet(null);}}>Aplicar filtros</button></>}
    </SheetContent></Sheet>
  </div></VideoShell>;
}
function TextResults({term}:{term:string}) {
  const q = useQuery(searchQuery(term));
  if(term.length < 3) return <p className="ex-note">Escribe al menos 3 letras.</p>;
  if(q.isPending) return <><p className="ex-note" role="status">Buscando animes…</p><SkelGrid/></>;
  if(q.isError) return <AxError error={q.error} onRetry={() => q.refetch()}/>;
  return q.data.length ? <AnimeGrid items={q.data}/> : <p className="ex-note">Sin resultados</p>;
}
function Browse({genre,airing,year,season,order}:{genre?:string|undefined;airing:boolean;year?:string|undefined;season?:string|undefined;order:string}) {
  const q = useInfiniteQuery(filterInfinite({genres:genre, status:airing ? 'RELEASING' : undefined,year,season,sort:'POPULARITY_DESC'}));
  const items = useMemo(() => {const seen = new Set<number>(); return orderExplore((q.data?.pages ?? []).flatMap(p => p.media).filter(m => !seen.has(m.anilistId) && seen.add(m.anilistId)),order);},[q.data,order]);
  if(q.isPending) return <SkelGrid/>;
  if(q.isError) return <AxError error={q.error} onRetry={() => q.refetch()}/>;
  return <>{items.length ? <AnimeGrid items={items}/> : <p className="ex-note">No hay animes con estos filtros.</p>}<LoadMore active={!!q.hasNextPage} loading={q.isFetchingNextPage} onMore={() => void q.fetchNextPage()}/></>;
}
