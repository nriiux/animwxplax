import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronRight, Film, Info, Play, Plus } from "lucide-react";
import { FlexEpisodes, FlexSaved, FlexStar } from "@/components/flex-icons";
import { toggleFavorite, useFavorites } from "@/lib/favorites";
import { useQuery } from "@tanstack/react-query";
import { heroQuery } from "@/lib/catalog-query";
import type { CatalogItem } from "@/lib/catalog.functions";

export function HomeHero({ items }: { items: CatalogItem[] }) {
  const { data } = useQuery(heroQuery);
  // Show the series' own saved covers instantly; swap to the HD covers once they arrive.
  const fallback = [...items.filter((c) => c.kind !== "movie"), ...items.filter((c) => c.kind === "movie")]
    .filter((c) => c.cover_url)
    .slice(0, 6)
    .map((c) => ({ ...c, src: c.cover_url! }));
  const slides = data?.length ? data : fallback;
  const favs = useFavorites();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (slides.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % slides.length), 5000);
    return () => clearInterval(t);
  }, [slides.length, i]);
  if (!slides.length) return <section className="hx" aria-hidden="true" />;
  const cur = slides[Math.min(i, slides.length - 1)]!;
  const fav = favs.includes(cur.id);
  return (
    <section className="hx" aria-label="Destacados">
      {slides.map((x, n) => (
        <img key={x.id} src={x.src} alt="" decoding="async" referrerPolicy="no-referrer" fetchPriority={n === 0 ? "high" : "low"} data-on={n === i} className="hx-img" />
      ))}
      <div className="hx-shade" />
      <div className="hx-body" key={cur.id}>
        <div className="hx-tags">
          <span className="hx-badge"><FlexStar />Destacado</span>
          <span className="hx-meta-soft">{cur.kind === "movie" ? "Película" : "Serie · TV"}</span>
        </div>
        <h2 className="hx-title">{cur.title}</h2>
        {cur.episodeCount > 0 && (
          <div className="hx-meta"><FlexEpisodes />{cur.episodeCount} episodios</div>
        )}
        {cur.description && <p className="hx-desc">{cur.description}</p>}
        <div className="hx-actions">
          <Link to="/contenido/$id" params={{ id: cur.id }} className="hx-btn hx-btn-main"><Play fill="currentColor" strokeWidth={0} />Ver ahora</Link>
          <Link to="/contenido/$id" params={{ id: cur.id }} className="hx-btn hx-btn-glass"><Info strokeWidth={2.2} />Más info</Link>
        </div>
        <button type="button" className="hx-btn hx-btn-glass hx-btn-sm" data-on={fav} onClick={() => toggleFavorite(cur.id)}>
          {fav ? <FlexSaved /> : <Plus strokeWidth={2.4} />}Mi lista
        </button>
      </div>
      {slides.length > 1 && (
        <button type="button" className="hx-next" aria-label="Siguiente portada" onClick={() => setI((v) => (v + 1) % slides.length)}>
          <ChevronRight strokeWidth={2.6} />
        </button>
      )}
      <div className="hx-dots">
        {slides.map((x, n) => (
          <button key={x.id} type="button" aria-label={x.title} data-on={n === i} onClick={() => setI(n)} />
        ))}
      </div>
    </section>
  );
}

export function HomeRow({ title, items }: { title: string; items: CatalogItem[] }) {
  if (!items.length) return null;
  return (
    <section className="home-row">
      <h2 className="home-row-title">{title}</h2>
      <div className="home-row-scroll">
        {items.map((c) => (
          <Link key={c.id} to="/contenido/$id" params={{ id: c.id }} className="home-poster">
            {c.cover_url ? <img src={c.cover_url} alt={c.title} loading="lazy" referrerPolicy="no-referrer" /> : <Film aria-hidden="true" />}
            <div className="home-poster-shade" />
            <strong>{c.title}</strong>
          </Link>
        ))}
      </div>
    </section>
  );
}
