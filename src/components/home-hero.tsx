import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Film } from "lucide-react";\nimport { useQuery } from "@tanstack/react-query";\nimport { heroQuery } from "@/lib/catalog-query";
import type { CatalogItem } from "@/lib/catalog.functions";

const FALLBACK = [
  { id: "", title: "Re:Zero", src: "/hero/rezero.jpg" },
  { id: "", title: "Mushoku Tensei", src: "/hero/mushoku.jpg" },
  { id: "", title: "Black Clover", src: "/hero/black-clover.jpg" },
];

export function HomeHero({ items: _items }: { items: CatalogItem[] }) {
  const { data } = useQuery(heroQuery);
  const slides = data && data.length ? data : FALLBACK;
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    const t = setInterval(() => setI((v) => (v + 1) % slides.length), 5000);
    return () => clearInterval(t);
  }, [slides.length]);
  const s = slides[i % slides.length]!;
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
          style={{ objectPosition: "50% 25%", opacity: n === i ? 1 : 0 }}
          className="home-hero-img"
        />
      ))}
      <div className="home-hero-shade" />
    </>
  );
  return (
    <section className="home-hero">
      {s.id ? (
        <Link to="/contenido/$id" params={{ id: s.id }} className="home-hero-link" aria-label={s.title}>{body}</Link>
      ) : (
        <div className="home-hero-link">{body}</div>
      )}
      <div className="home-hero-dots">
        {slides.map((x, n) => (
          <button key={x.src + n} aria-label={x.title} className={n === i ? "active" : ""} onClick={() => setI(n)} />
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
