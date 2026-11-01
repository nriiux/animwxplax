import { createFileRoute } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Search } from "@/components/app-icons";
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { AnimeGrid, AxError, LoadMore, SkelGrid } from "@/components/animex-ui";
import { filterInfinite, searchQuery } from "@/lib/animex";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/buscar")({
  head: () => ({
    meta: [
      { title: "Buscar — AniVell" },
      { name: "description", content: "Busca cualquier anime por nombre, género, año o temporada." },
      { property: "og:title", content: "Buscar — AniVell" },
      { property: "og:description", content: "Busca cualquier anime por nombre, género, año o temporada." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SearchPage,
});

const GENRES: [string, string][] = [
  ["Action", "Acción"], ["Romance", "Romance"], ["Comedy", "Comedia"], ["Adventure", "Aventura"], ["Fantasy", "Fantasía"],
  ["Drama", "Drama"], ["Slice of Life", "Recuentos"], ["Sci-Fi", "Ciencia ficción"], ["Mystery", "Misterio"], ["Supernatural", "Sobrenatural"],
  ["Horror", "Terror"], ["Psychological", "Psicológico"], ["Thriller", "Suspenso"], ["Sports", "Deportes"], ["Mecha", "Mecha"], ["Music", "Música"],
];
const SORTS: [string, string][] = [["POPULARITY_DESC", "Popularidad"], ["TRENDING_DESC", "Tendencia"], ["SCORE_DESC", "Puntuación"]];
const SEASONS: [string, string][] = [["", "Temporada"], ["WINTER", "Invierno"], ["SPRING", "Primavera"], ["SUMMER", "Verano"], ["FALL", "Otoño"]];
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 30 }, (_, i) => String(THIS_YEAR + 1 - i));

function useDebounced<T>(v: T, ms: number) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

function SearchPage() {
  const t = useT();
  const [q, setQ] = useState("");
  const term = useDebounced(q.trim(), 350);
  return (
    <VideoShell>
      <ScreenHeader title="search" />
      <div className="search-field" role="search">
        <Search aria-hidden="true" />
        <input aria-label={t("search")} placeholder={t("searchPlaceholder")} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {term ? <TextResults term={term} /> : <FilterBrowse />}
    </VideoShell>
  );
}

function TextResults({ term }: { term: string }) {
  const q = useQuery(searchQuery(term));
  if (term.length < 3) return <p className="catalog-note">Escribe al menos 3 letras.</p>;
  if (q.isPending) return <SkelGrid />;
  if (q.isError) return <AxError error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data.length) return <div className="search-empty"><Search aria-hidden="true" /><p>Sin resultados</p></div>;
  return <AnimeGrid items={q.data} />;
}

function FilterBrowse() {
  const [genre, setGenre] = useState("");
  const [year, setYear] = useState("");
  const [season, setSeason] = useState("");
  const [sort, setSort] = useState("POPULARITY_DESC");
  const q = useInfiniteQuery(filterInfinite({ genres: genre || undefined, year: year || undefined, season: season || undefined, sort }));
  const items = useMemo(() => {
    const seen = new Set<number>();
    return (q.data?.pages ?? []).flatMap((p) => p.media).filter((m) => !seen.has(m.anilistId) && seen.add(m.anilistId));
  }, [q.data]);
  return (
    <>
      <div className="ax-chips" role="group" aria-label="Géneros">
        <button type="button" data-on={!genre} onClick={() => setGenre("")}>Todos</button>
        {GENRES.map(([k, l]) => <button key={k} type="button" data-on={genre === k} onClick={() => setGenre(genre === k ? "" : k)}>{l}</button>)}
      </div>
      <div className="ax-filters">
        <select aria-label="Año" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">Año</option>
          {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select aria-label="Temporada" value={season} onChange={(e) => setSeason(e.target.value)}>
          {SEASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select aria-label="Orden" value={sort} onChange={(e) => setSort(e.target.value)}>
          {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {q.isPending ? <SkelGrid /> : q.isError ? <AxError error={q.error} onRetry={() => q.refetch()} /> : items.length ? (
        <>
          <AnimeGrid items={items} />
          <LoadMore active={!!q.hasNextPage} loading={q.isFetchingNextPage} onMore={() => void q.fetchNextPage()} />
        </>
      ) : <p className="catalog-note">No hay animes con estos filtros.</p>}
    </>
  );
}
