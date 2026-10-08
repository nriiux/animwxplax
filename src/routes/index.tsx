import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { EmptyMediaStructure, ScreenHeader, VideoShell, Note, Heading } from "@/components/video-shell";
import { CatalogGrid } from "@/components/catalog-grid";
import { catalogQuery } from "@/lib/catalog-query";
import { HomeHero, HomeRow } from "@/components/home-hero";
import { useT } from "@/lib/i18n";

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
      <ScreenHeader title="home" />
      <Note k="couldNotLoad" />
    </VideoShell>
  ),
  component: Index,
});

function Index() {
  const { data } = useSuspenseQuery(catalogQuery);
  const t = useT();
  const withCover = data.filter((c) => c.cover_url);
  const series = data.filter((c) => c.kind !== "movie");
  const movies = data.filter((c) => c.kind === "movie");
  return (
    <VideoShell>
      {data.length ? (
        <>
          <HomeHero items={(withCover.length ? withCover : data).slice(0, 8)} />
          <HomeRow title={t("recentlyUpdated")} items={data.slice(0, 20)} />
          <HomeRow title={t("series")} items={series.slice(20, 40).length ? series.slice(20, 40) : series.slice(0, 20)} />
          {movies.length > 0 && <HomeRow title={t("movie")} items={movies.slice(0, 20)} />}
        </>
      ) : (
        <>
          <ScreenHeader title="home" />
          <EmptyMediaStructure />
        </>
      )}
    </VideoShell>
  );
}
