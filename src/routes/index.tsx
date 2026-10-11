import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { EmptyMediaStructure, ScreenHeader, VideoShell, Note } from "@/components/video-shell";
import { catalogQuery, genresQuery } from "@/lib/catalog-query";
import type { CatalogItem } from "@/lib/catalog.functions";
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
  const series = data.filter((c) => c.kind !== "movie");
  const movies = data.filter((c) => c.kind === "movie");
  return (
    <VideoShell>
      {data.length ? (
        <>
          <HomeHero items={data} />
          <GenreRows items={series} />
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

const GENRES: [string, string][] = [
  ["Romance", "Romance"], ["Action", "Acción"], ["Isekai", "Isekai"], ["Adventure", "Aventura"], ["Comedy", "Comedia"],
  ["Fantasy", "Fantasía"], ["Drama", "Drama"], ["Slice Of Life", "Recuentos de la vida"], ["Sci-Fi", "Ciencia ficción"],
  ["Mystery", "Misterio"], ["Supernatural", "Sobrenatural"], ["Horror", "Terror"], ["Psychological", "Psicológico"],
  ["Thriller", "Suspenso"], ["Sports", "Deportes"], ["Mecha", "Mecha"], ["Music", "Música"], ["Ecchi", "Ecchi"],
];

function GenreRows({ items }: { items: CatalogItem[] }) {
  const titles = items.map((c) => c.title);
  const { data } = useQuery({ ...genresQuery(titles), enabled: titles.length > 0 });
  if (!data) return <HomeRow title="# Anime" items={items} />;
  // Each series appears in only one row: the first of its genres in GENRES order.
  const used = new Set<string>();
  return (
    <>
      {GENRES.map(([key, label]) => {
        const list = items.filter((c) => !used.has(c.id) && (data[c.title] ?? []).some((g) => g.toLowerCase() === key.toLowerCase()));
        list.forEach((c) => used.add(c.id));
        return list.length ? <HomeRow key={key} title={`# ${label}`} items={list} /> : null;
      })}
      {/* Series without a recognized genre still appear, so nothing goes missing. */}
      <HomeRow title="# Anime" items={items.filter((c) => !used.has(c.id))} />
    </>
  );
}
