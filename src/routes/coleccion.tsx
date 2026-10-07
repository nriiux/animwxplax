import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { LibraryBig } from "lucide-react";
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
  const sorted = [...data].sort((a, b) => a.title.localeCompare(b.title));
  return (
    <VideoShell>
      <ScreenHeader title="collection" />
      {sorted.length ? (
        <CatalogGrid items={sorted} />
      ) : (
        <div className="quiet-empty">
          <LibraryBig aria-hidden="true" />
        </div>
      )}
    </VideoShell>
  );
}
