import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Film } from "lucide-react";
import type { CatalogItem } from "@/lib/catalog.functions";
import blackClover from "@/assets/hero-7.jpg.asset.json";
import mushoku from "@/assets/hero-8.jpg.asset.json";
import rezero from "@/assets/hero-9.jpg.asset.json";

const SLIDES = [
  { title: "Re:Zero", match: ["re:zero", "re zero", "rezero"], src: rezero.url, pos: "50% 30%" },
  { title: "Mushoku Tensei", match: ["mushoku"], src: mushoku.url, pos: "50% 35%" },
  { title: "Black Clover", match: ["black clover"], src: blackClover.url, pos: "50% 35%" },
];

export function HomeHero({ items }: { items: CatalogItem[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % SLIDES.length), 5000);
    return () => clearInterval(t);
  }, []);
  const s = SLIDES[i]!;
  const hit = items.find((c) => s.match.some((m) => c.title.toLowerCase().includes(m)));
  const body = (
    <>
      {SLIDES.map((x, n) => (
        <img
          key={x.src}
          src={x.src}
          alt={x.title}
          decoding="async"
          fetchPriority={n === 0 ? "high" : "low"}
          style={{ objectPosition: x.pos, opacity: n === i ? 1 : 0 }}
          className="home-hero-img"
        />
      ))}
      <div className="home-hero-shade" />
    </>
  );
  return (
    <section className="home-hero">
      {hit ? (
        <Link to="/contenido/$id" params={{ id: hit.id }} className="home-hero-link" aria-label={s.title}>{body}</Link>
      ) : (
        <div className="home-hero-link">{body}</div>
      )}
      <div className="home-hero-dots">
        {SLIDES.map((x, n) => (
          <button key={x.src} aria-label={x.title} className={n === i ? "active" : ""} onClick={() => setI(n)} />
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
