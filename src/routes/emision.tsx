import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ScreenHeader, VideoShell } from "@/components/video-shell";
import { AnimeGrid, AxError, Cover, LoadMore, Skel, SkelGrid } from "@/components/animex-ui";
import { Button } from "@/components/ui/button";
import { Clock3, CalendarDays, ChevronRight } from "lucide-react";
import { filterInfinite, scheduleQuery, type ScheduleDay } from "@/lib/animex";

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

type Item = ScheduleDay["items"][number];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_ES: Record<string, string> = { Monday: "Lunes", Tuesday: "Martes", Wednesday: "Miércoles", Thursday: "Jueves", Friday: "Viernes", Saturday: "Sábado", Sunday: "Domingo" };
const PARTS = [
  { key: "madrugada", label: "Madrugada", from: 0 },
  { key: "manana", label: "Mañana", from: 6 },
  { key: "tarde", label: "Tarde", from: 12 },
  { key: "noche", label: "Noche", from: 19 },
] as const;
const SORTS = [
  { value: "POPULARITY_DESC", label: "Populares" },
  { value: "TRENDING_DESC", label: "Tendencia" },
  { value: "SCORE_DESC", label: "Mejor valorados" },
] as const;

const timeFmt = (s: number) => new Date(s * 1000).toLocaleTimeString("es-HN", { hour: "numeric", minute: "2-digit" });
const compactTimeFmt = (s: number) => new Date(s * 1000).toLocaleTimeString("es-HN", { hour: "2-digit", minute: "2-digit", hour12: false });
const localDay = (s: number) => new Date(s * 1000).toLocaleDateString("en-US", { weekday: "long" });
const monthFmt = (d: Date) => d.toLocaleDateString("es-HN", { month: "short" }).replace(".", "");

/** Countdown label relative to now: "En 45 min", "En 3 h 20 min", "En 2 días" or "Emitido". */
function untilLabel(airingAt: number, now: number) {
  const mins = Math.round((airingAt * 1000 - now) / 60_000);
  if (mins <= 0) return mins > -30 ? "Estrenando" : "Emitido";
  if (mins < 60) return `En ${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `En ${h} h${mins % 60 ? ` ${mins % 60} min` : ""}`;
  const d = Math.round(h / 24);
  return `En ${d} ${d === 1 ? "día" : "días"}`;
}

/** Ticks every minute after hydration so countdowns stay current without SSR mismatches. */
function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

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
  const now = useNow();
  // Group by the viewer's local weekday so times and days match the phone's clock.
  const byDay = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const d of DAYS) m.set(d, []);
    const seen = new Set<string>();
    for (const day of q.data ?? []) for (const it of day.items) {
      const k = `${it.anilistId}-${it.episode}`;
      if (seen.has(k)) continue;
      seen.add(k);
      m.get(it.airingAt ? localDay(it.airingAt) : day.day)?.push(it);
    }
    for (const list of m.values()) list.sort((a, b) => a.airingAt - b.airingAt);
    return m;
  }, [q.data]);

  // Current local week, Monday to Sunday, for the date numbers on each tab.
  const week = useMemo(() => {
    if (now == null) return null;
    const base = new Date(now);
    base.setHours(0, 0, 0, 0);
    base.setDate(base.getDate() - ((base.getDay() + 6) % 7));
    return DAYS.map((_, i) => { const d = new Date(base); d.setDate(base.getDate() + i); return d; });
  }, [now == null ? null : new Date(now).toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = now == null ? null : new Date(now).toLocaleDateString("en-US", { weekday: "long" });
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? today ?? "Monday";
  const items = byDay.get(day) ?? [];
  const total = useMemo(() => [...byDay.values()].reduce((n, l) => n + l.length, 0), [byDay]);
  const nextId = now == null ? null : items.find((it) => it.airingAt * 1000 > now);
  const groups = PARTS.map((p, i) => ({
    ...p,
    list: items.filter((it) => {
      const h = it.airingAt ? new Date(it.airingAt * 1000).getHours() : 12;
      return h >= p.from && h < (PARTS[i + 1]?.from ?? 24);
    }),
  })).filter((g) => g.list.length);
  const spot = useMemo(() => {
    if (now == null) return null;
    let best: Item | null = null;
    for (const l of byDay.values()) for (const it of l) if (it.airingAt * 1000 > now && (!best || it.airingAt < best.airingAt)) best = it;
    return best;
  }, [byDay, now]);
  const dayDate = week?.[DAYS.indexOf(day)];
  const first = week?.[0], last = week?.[6];
  const range = first && last ? `${first.getDate()} ${monthFmt(first)} – ${last.getDate()} ${monthFmt(last)}` : "";

  return (
    <section className="ax-section em-sched">
      <div className="em-head">
        <div>
          <h2 className="home-row-title em-title"><CalendarDays aria-hidden="true" />Horario semanal</h2>
          <p className="em-sub">{range ? `Semana del ${range}` : "\u00a0"}{total ? ` · ${total} estrenos` : ""}</p>
        </div>
        {picked && picked !== today && today && (
          <Button variant="ghost" type="button" className="em-today" onClick={() => setPicked(null)}>Hoy</Button>
        )}
      </div>

      {spot && now != null && (
        <Link to="/anime/$slug" params={{ slug: spot.slug }} className="em-spot">
          <span className="em-spot-bg" aria-hidden="true"><Cover src={spot.cover} alt="" /></span>
          <span className="em-spot-top">
            <span className="em-spot-kicker"><i aria-hidden="true" />Próximo estreno</span>
            <span className="em-spot-count">{untilLabel(spot.airingAt, now)}</span>
          </span>
          <span className="em-spot-copy">
            <span className="em-spot-text">
              <span className="em-spot-episode">Episodio {spot.episode}</span>
              <strong>{spot.title}</strong>
              <span className="em-spot-meta"><CalendarDays aria-hidden="true" />{DAY_ES[localDay(spot.airingAt)]}<span aria-hidden="true">·</span>{timeFmt(spot.airingAt)}</span>
            </span>
            <span className="em-spot-action" aria-hidden="true"><ChevronRight /></span>
          </span>
        </Link>
      )}

      <div className="em-days" role="tablist" aria-label="Día de la semana">
        {DAYS.map((d, i) => {
          const n = byDay.get(d)?.length ?? 0;
          return (
            <Button variant="ghost" key={d} type="button" role="tab" id={`em-tab-${d}`} aria-controls="em-agenda" aria-selected={d === day} onKeyDown={(e) => { const offset = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!offset) return; e.preventDefault(); const target = DAYS[(i + offset + 7) % 7]; if (target) { setPicked(target); document.getElementById(`em-tab-${target}`)?.focus(); } }} data-on={d === day} data-today={d === today} onClick={() => setPicked(d)}>
              <span className="em-day-name">{d === today ? "Hoy" : (DAY_ES[d] ?? d).slice(0, 3)}</span>
              <span className="em-day-num">{week?.[i] ? week[i]?.getDate() : "\u00a0"}</span>
              <span className="em-day-count" aria-label={`${n} estrenos`}>{q.isPending ? "\u00a0" : n}</span>
            </Button>
          );
        })}
      </div>

      <div className="em-agenda-summary">
        <span><Clock3 aria-hidden="true" />{now == null ? "Hora local" : Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll("_", " ")}</span>
        {nextId && <span className="em-next-summary">Próximo · {timeFmt(nextId.airingAt)}</span>}
      </div>
      <div className="em-day-title">
        <div>
          <strong>{DAY_ES[day]}</strong>
          {dayDate && <small>{dayDate.getDate()} de {dayDate.toLocaleDateString("es-HN", { month: "long" })}</small>}
        </div>
        {!q.isPending && !q.isError && <span>{items.length} {items.length === 1 ? "episodio" : "episodios"}</span>}
      </div>

      <div id="em-agenda" role="tabpanel" aria-labelledby={`em-tab-${day}`}>
      {q.isPending ? (
        <div className="em-list">{Array.from({ length: 4 }, (_, i) => <Skel key={i} className="em-skel" />)}</div>
      ) : q.isError ? <AxError error={q.error} onRetry={() => q.refetch()} /> : groups.length ? (
        groups.map((g) => (
          <div key={g.key} className="em-group">
            <h3 className="em-part">{g.label}<span>{g.list.length}</span></h3>
            <div className="em-list">
              {g.list.map((it) => {
                const status = now != null && it.airingAt ? untilLabel(it.airingAt, now) : "";
                const aired = status === "Emitido";
                const isNext = nextId === it;
                return (
                  <Link key={`${it.anilistId}-${it.episode}`} to="/anime/$slug" params={{ slug: it.slug }} className="em-card" data-aired={aired} data-next={isNext}>
                    <span className="em-time-wrap">
                      <time className="em-time">{it.airingAt ? compactTimeFmt(it.airingAt) : it.airingTime}</time>
                      <span className="em-timeline-dot" aria-hidden="true" />
                    </span>
                    <span className="em-img"><Cover src={it.cover} alt="" /></span>
                    <span className="em-copy">
                      <strong>{it.title}</strong>
                      <span className="em-meta">
                        <small>Episodio {it.episode}</small>
                        {status && <em data-tone={aired ? "muted" : isNext || status === "Estrenando" ? "live" : "soon"}>{isNext ? `Siguiente · ${status}` : status}</em>}
                      </span>
                    </span>
                    <ChevronRight className="em-card-arrow" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          </div>
        ))
      ) : <p className="catalog-note em-empty">Sin estrenos programados para el {(DAY_ES[day] ?? day).toLowerCase()}.</p>}
      </div>
    </section>
  );
}

function AiringNow() {
  const [sort, setSort] = useState<string>(SORTS[0].value);
  const q = useInfiniteQuery(filterInfinite({ status: "RELEASING", sort }));
  const items = useMemo(() => {
    const seen = new Set<number>();
    return (q.data?.pages ?? []).flatMap((p) => p.media).filter((m) => !seen.has(m.anilistId) && seen.add(m.anilistId));
  }, [q.data]);
  return (
    <section className="ax-section em-now">
      <div className="em-head">
        <div>
          <span className="em-section-kicker">Temporada actual</span>
          <h2 className="home-row-title">En emisión actual</h2>
          <p className="em-sub">Series que estrenan capítulos esta temporada</p>
        </div>
      </div>
      <div className="em-sorts" role="tablist" aria-label="Ordenar">
        {SORTS.map((s) => (
          <Button variant="ghost" key={s.value} type="button" role="tab" aria-selected={s.value === sort} data-on={s.value === sort} onClick={() => setSort(s.value)}>{s.label}</Button>
        ))}
      </div>
      {q.isPending ? <SkelGrid /> : q.isError ? <AxError error={q.error} onRetry={() => q.refetch()} /> : (
        <>
          <AnimeGrid items={items} />
          <LoadMore active={!!q.hasNextPage} loading={q.isFetchingNextPage} onMore={() => void q.fetchNextPage()} />
        </>
      )}
    </section>
  );
}
