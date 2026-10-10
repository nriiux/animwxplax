import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Search } from "@/components/app-icons";
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { CatalogGrid } from "@/components/catalog-grid";
import { catalogQuery } from "@/lib/catalog-query";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/buscar")({
  head: () => ({
    meta: [
      { title: "Search — AniVell" },
      { name: "description", content: "Search every series and movie in AniVell." },
      { property: "og:title", content: "Search — AniVell" },
      { property: "og:description", content: "Search every series and movie in AniVell." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery),
  component: SearchPage,
});

function SearchPage() {
  const t = useT();
  const { data } = useSuspenseQuery(catalogQuery);
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const results = term ? data.filter((c) => c.title.toLowerCase().includes(term)) : [];
  return (
    <VideoShell>
      <ScreenHeader title="search" />
      <div className="search-field" role="search">
        <Search aria-hidden="true" />
        <input aria-label={t("search")} placeholder={t("searchPlaceholder")} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {term && results.length ? (
        <CatalogGrid items={results} />
      ) : (
        <div className="search-empty">
          <Search aria-hidden="true" />
          <p>{term ? t("noResults") : t("startTyping")}</p>
        </div>
      )}
    </VideoShell>
  );
}
