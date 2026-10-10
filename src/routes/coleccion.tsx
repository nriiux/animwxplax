import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Heart } from "@/components/app-icons";
import { useFavorites } from "@/lib/favorites";
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { CatalogGrid } from "@/components/catalog-grid";
import { catalogQuery } from "@/lib/catalog-query";

export const Route = createFileRoute("/coleccion")({
  head: () => ({
    meta: [
      { title: "Collection — AniVell" },
      { name: "description", content: "The full collection of series and movies in AniVell." },
      { property: "og:title", content: "Collection — AniVell" },
      { property: "og:description", content: "The full collection of series and movies in AniVell." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery),
  component: CollectionPage,
});

function CollectionPage() {
  const { data } = useSuspenseQuery(catalogQuery);
  const favs = useFavorites();
  const sorted = data.filter((c) => favs.includes(c.id)).sort((a, b) => a.title.localeCompare(b.title));
  return (
    <VideoShell>
      <ScreenHeader title="collection" />
      {sorted.length ? (
        <CatalogGrid items={sorted} />
      ) : (
        <div className="quiet-empty">
          <Heart aria-hidden="true" />
          <p className="catalog-note">Tap the heart on any series to save it here.</p>
        </div>
      )}
    </VideoShell>
  );
}
