import { Link } from "@tanstack/react-router";
import { Film } from "@/components/app-icons";
import { useT } from "@/lib/i18n";
import type { CatalogItem } from "@/lib/catalog.functions";

export function CatalogGrid({ items }: { items: CatalogItem[] }) {
  const t = useT();
  return (
    <div className="catalog-grid">
      {items.map((c) => (
        <Link key={c.id} to="/contenido/$id" params={{ id: c.id }} className="catalog-card">
          <div className="catalog-cover">
            {c.cover_url ? (
              <img src={c.cover_url} alt={c.title} loading="lazy" referrerPolicy="no-referrer" />
            ) : (
              <Film aria-hidden="true" />
            )}
          </div>
          <strong>{c.title}</strong>
          <span>{c.episodeCount ? `${c.episodeCount} ${t("chaptersCount")}` : c.kind === "movie" ? t("movie") : t("series")}</span>
        </Link>
      ))}
    </div>
  );
}
