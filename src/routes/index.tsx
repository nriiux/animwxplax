import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { EmptyMediaStructure, ScreenHeader, VideoShell } from "@/components/video-shell";
import { CatalogGrid } from "@/components/catalog-grid";
import { catalogQuery } from "@/lib/catalog-query";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Home — Video" },
      { name: "description", content: "Latest series and movies synced to Video." },
      { property: "og:title", content: "Home — Video" },
      { property: "og:description", content: "Latest series and movies synced to Video." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery),
  errorComponent: () => (
    <VideoShell>
      <ScreenHeader title="Home" />
      <p className="catalog-note">Could not load content.</p>
    </VideoShell>
  ),
  component: Index,
});

function Index() {
  const { data } = useSuspenseQuery(catalogQuery);
  return (
    <VideoShell>
      <ScreenHeader title="Home" />
      {data.length ? (
        <>
          <h2 className="catalog-heading">Recently updated</h2>
          <CatalogGrid items={data.slice(0, 60)} />
        </>
      ) : (
        <EmptyMediaStructure />
      )}
    </VideoShell>
  );
}
