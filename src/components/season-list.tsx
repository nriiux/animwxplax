import { Link } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Cover } from "@/components/animex-ui";
import { animeQuery, type AnimeDetail } from "@/lib/animex";

export type Season = { slug: string; anilistId: number; title: string; cover: string; episodes: number; year?: number | null };
const SERIES = new Set(["TV", "TV_SHORT", "ONA"]);
const toSeason = (slug: string, a: AnimeDetail): Season => ({ slug, anilistId: a.anilistId, title: a.title, cover: a.cover, episodes: a.episodes.length, year: a.year ?? null });
const link = (a: AnimeDetail, rel: "PREQUEL" | "SEQUEL") => a.related?.find((r) => r.relation === rel && (!r.format || SERIES.has(r.format)));

/** Walks PREQUEL/SEQUEL links from the AnimeX detail to list every season in order. */
export const seasonsQuery = (qc: QueryClient, slug: string) => queryOptions({
  queryKey: ["animex", "seasons", slug],
  staleTime: 60 * 60_000,
  queryFn: async () => {
    const start = await qc.fetchQuery(animeQuery(slug));
    const seen = new Set([start.anilistId]);
    const walk = async (from: AnimeDetail, rel: "PREQUEL" | "SEQUEL") => {
      const out: Season[] = [];
      let cur = from;
      for (let i = 0; i < 10; i++) {
        const r = link(cur, rel);
        if (!r || seen.has(r.anilistId)) break;
        seen.add(r.anilistId);
        try { cur = await qc.fetchQuery(animeQuery(r.slug)); } catch { break; }
        out.push(toSeason(r.slug, cur));
      }
      return out;
    };
    const [before, after] = await Promise.all([walk(start, "PREQUEL"), walk(start, "SEQUEL")]);
    return [...before.reverse(), toSeason(slug, start), ...after];
  },
});

export function SeasonList({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const q = useQuery(seasonsQuery(qc, slug));
  if (!q.data || q.data.length < 2) return null;
  return (
    <section className="home-row ax-row">
      <h2 className="home-row-title">Temporadas</h2>
      <div className="home-row-scroll">
        {q.data.map((s, i) => (
          <Link key={s.anilistId} to="/anime/$slug" params={{ slug: s.slug }} className="ax-poster" data-on={s.slug === slug} aria-current={s.slug === slug ? "page" : undefined}>
            <span className="ax-poster-img"><Cover src={s.cover} alt={s.title} /></span>
            <strong>Temporada {i + 1}</strong>
            <small>{s.slug === slug ? "Viendo ahora" : `${s.episodes} episodios${s.year ? ` · ${s.year}` : ""}`}</small>
          </Link>
        ))}
      </div>
    </section>
  );
}
