import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { AnimeGrid, AxError, Cover, LoadMore, Skel, SkelGrid } from "@/components/animex-ui";
import { filterInfinite, scheduleQuery } from "@/lib/animex";

export const Route = createFileRoute("/emision")({
  head: () => ({
    meta: [
      { title: "Emisión — AniVell" },
      { name: "description", content: "Horario semanal de estrenos y todos los animes en emisión actual." },
      { property: "og:title", content: "Emisión — AniVell" },
      { property: "og:description", content: "Horario semanal de estrenos y todos los animes en emisión actual." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AiringPage,
});

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_ES: Record<string, string> = { Monday: "Lunes", Tuesday: "Martes", Wednesday: "Miércoles", Thursday: "Jueves", Friday: "Viernes", Saturday: "Sábado", Sunday: "Domingo" };
const timeFmt = (s: number) => new Date(s * 1000).toLocaleTimeString("es-HN", { hour: "numeric", minute: "2-digit" });
const localDay = (s: number) => new Date(s * 1000).toLocaleDateString("en-US", { weekday: "long" });

function AiringPage() {
  return (
    <VideoShell>
      <ScreenHeader title="airing" />
      <WeeklySchedule />
      <AiringNow />
    </VideoShell>
  );
}

function WeeklySchedule() {
  const q = useQuery(scheduleQuery);
  // Group by the viewer's local weekday so times and days match the phone's clock.
  const byDay = useMemo(() => {
    const m = new Map<string, NonNullable<typeof q.data>[number]["items"]>();
    for (const d of DAYS) m.set(d, []);
    for (const day of q.data ?? []) for (const it of day.items) m.get(it.airingAt ? localDay(it.airingAt) : day.day)?.push(it);
    for (const list of m.values()) list.sort((a, b) => a.airingAt - b.airingAt);
    return m;
  }, [q.data]);
  const today = new Date().toLocaleDateString("en-US", { weekday: "long" });
  const [day, setDay] = useState(today);
  const items = byDay.get(day) ?? [];
  return (
    <section className="ax-section">
      <h2 className="home-row-title">Horario semanal</h2>
      <div className="ax-days" role="tablist">
        {DAYS.map((d) => (
          <button key={d} type="button" role="tab" aria-selected={d === day} data-on={d === day} onClick={() => setDay(d)}>
            {DAY_ES[d]!.slice(0, 3)}
            {d === today && <i aria-hidden="true" />}
          </button>
        ))}
      </div>
      {q.isPending ? (
        <div className="ax-sched">{Array.from({ length: 4 }, (_, i) => <Skel key={i} className="ax-skel-sched" />)}</div>
      ) : q.isError ? <AxError error={q.error} onRetry={() => q.refetch()} /> : items.length ? (
        <div className="ax-sched">
          {items.map((it) => (
            <Link key={`${it.anilistId}-${it.episode}`} to="/anime/$slug" params={{ slug: it.slug }} className="ax-sched-card">
              <span className="ax-sched-img"><Cover src={it.cover} alt="" /></span>
              <span className="ax-sched-copy">
                <strong>{it.title}</strong>
                <small>Episodio {it.episode}</small>
              </span>
              <time className="ax-sched-time">{it.airingAt ? timeFmt(it.airingAt) : it.airingTime}</time>
            </Link>
          ))}
        </div>
      ) : <p className="catalog-note">Sin estrenos programados para el {DAY_ES[day]!.toLowerCase()}.</p>}
    </section>
  );
}

function AiringNow() {
  const q = useInfiniteQuery(filterInfinite({ status: "RELEASING", sort: "POPULARITY_DESC" }));
  const items = useMemo(() => {
    const seen = new Set<number>();
    return (q.data?.pages ?? []).flatMap((p) => p.media).filter((m) => !seen.has(m.anilistId) && seen.add(m.anilistId));
  }, [q.data]);
  return (
    <section className="ax-section">
      <h2 className="home-row-title">En emisión actual</h2>
      {q.isPending ? <SkelGrid /> : q.isError ? <AxError error={q.error} onRetry={() => q.refetch()} /> : (
        <>
          <AnimeGrid items={items} />
          <LoadMore active={!!q.hasNextPage} loading={q.isFetchingNextPage} onMore={() => void q.fetchNextPage()} />
        </>
      )}
    </section>
  );
}
