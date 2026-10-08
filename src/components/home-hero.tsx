import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Film } from "lucide-react";
import type { CatalogItem } from "@/lib/catalog.functions";

export function HomeHero({ items }: { items: CatalogItem[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % items.length), 5000);
    return () => clearInterval(t);
  }, [items.length]);
  const c = items[i];
  if (!c) return null;
  return (
    <section className="home-hero">
      <Link to="/contenido/$id" params={{ id: c.id }} className="home-hero-link">
        {c.cover_url ? (
          <img key={c.id} src={c.cover_url} alt={c.title} referrerPolicy="no-referrer" />
        ) : (
          <div className="home-hero-empty"><Film aria-hidden="true" /></div>
        )}
        <div className="home-hero-shade" />
        <h2>{c.title}</h2>
      </Link>
      <div className="home-hero-dots">
        {items.map((x, n) => (
          <button key={x.id} aria-label={x.title} className={n === i ? "active" : ""} onClick={() => setI(n)} />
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
