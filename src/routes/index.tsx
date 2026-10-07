import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { EmptyMediaStructure, ScreenHeader, VideoShell } from "@/components/video-shell";
import { CatalogGrid } from "@/components/catalog-grid";
import { catalogQuery } from "@/lib/catalog-query";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AniVell" },
      { name: "description", content: "AniVell is a modern anime platform crafted by Marlon, built with a clean design, smooth experience, and a passion for discovering great stories." },
      { property: "og:title", content: "AniVell" },
      { property: "og:description", content: "AniVell is a modern anime platform crafted by Marlon, built with a clean design, smooth experience, and a passion for discovering great stories." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://animexwo.vercel.app/" },
      { property: "og:image", content: "https://animexwo.vercel.app/og-cover.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "https://animexwo.vercel.app/og-cover.jpg" },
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
