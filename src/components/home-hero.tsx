import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Film } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { heroQuery } from "@/lib/catalog-query";
import type { CatalogItem } from "@/lib/catalog.functions";

export function HomeHero({ items: _items }: { items: CatalogItem[] }) {
  const { data } = useQuery(heroQuery);
  const slides = data ?? [];
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    const t = setInterval(() => setI((v) => (v + 1) % Math.max(1, slides.length)), 3500);
    return () => clearInterval(t);
  }, [slides.length]);
  if (!slides.length) return <section className="home-hero" aria-hidden="true" />;
  const body = (
    <>
      {slides.map((x, n) => (
        <img
          key={x.src + n}
          src={x.src}
          alt={x.title}
          decoding="async"
          referrerPolicy="no-referrer"
          fetchPriority={n === 0 ? "high" : "low"}
          style={{ objectPosition: "50% 25%" }}
          data-on={n === i}
          className="home-hero-img"
        />
      ))}
      <div className="home-hero-shade" />
    </>
  );
  return (
    <section className="home-hero home-hero-v3" aria-label="Portadas">
      <div className="home-hero-link">{body}</div>
      <div className="home-hero-bars">
        {slides.map((x, n) => (
          <button key={x.src + n + (n === i ? "on" : "")} aria-label={x.title} data-on={n === i} data-done={n < i} onClick={() => setI(n)}><i /></button>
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
