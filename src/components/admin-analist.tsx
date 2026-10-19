import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock, RefreshCw, Loader2, Search } from "@/components/app-icons";
import { Button } from "@/components/ui/button";
import { listAnalistSeries, researchAiring, syncSeriesNow } from "@/lib/admin.functions";
import { AIRING_TIME_ZONE } from "@/lib/airing-policy";

type Row = Awaited<ReturnType<typeof listAnalistSeries>>[number];
const statusLabel: Record<string, string> = { RELEASING: "En emisión", NOT_YET_RELEASED: "Próximamente", FINISHED: "Finalizada", CANCELLED: "Cancelada", HIATUS: "En pausa" };

export function AnalistTab({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const list = useServerFn(listAnalistSeries);
  const research = useServerFn(researchAiring);
  const scan = useServerFn(syncSeriesNow);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const fail = useCallback((e: unknown) => {
    const message = e instanceof Error ? e.message : "No se pudo consultar el calendario";
    if (/Unauthorized|expired/i.test(message)) onAuthError();
    else setError(message);
  }, [onAuthError]);
  const load = useCallback(async () => { try { setRows(await list({ data: { token } })); } catch (e) { fail(e); } }, [list, token, fail]);
  useEffect(() => { void load(); }, [load]);
  const shown = useMemo(() => (rows ?? []).filter((r) => r.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a, b) => Number(Boolean(b.next)) - Number(Boolean(a.next)) || (a.next ?? "").localeCompare(b.next ?? "") || a.title.localeCompare(b.title)), [rows, query]);
  const run = async (id: string, kind: "research" | "scan") => {
    setBusy(id); setError("");
    try {
      if (kind === "research") await research({ data: { token, id } });
      else { const result = await scan({ data: { token, id } }); if (result.error) setError(result.error); }
      await load();
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  return <section className="analist-section" aria-label="Calendario de emisión Analist">
    <div className="analist-heading"><div><h2>Analist</h2><span>{rows?.length ?? "—"} series · Hora de Honduras</span></div><Button variant="ghost" size="icon" aria-label="Actualizar calendario" disabled={busy !== null} onClick={() => void load()}><RefreshCw /></Button></div>
    <label className="sync-search"><Search /><input type="search" placeholder="Buscar serie" aria-label="Buscar serie en Analist" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {!rows && !error && <p className="catalog-note"><Loader2 className="spin" /> Cargando calendario…</p>}
    {rows && !shown.length && <p className="catalog-note">{rows.length ? "Sin coincidencias." : "Aún no hay series."}</p>}
    <div className="analist-list">{shown.map((r) => {
      const status = statusLabel[r.schedule?.release_status ?? ""] ?? "Emisión sin confirmar";
      const day = r.next ? new Intl.DateTimeFormat("es-HN", { timeZone: AIRING_TIME_ZONE, weekday: "long" }).format(new Date(r.next)) : null;
      const hour = r.next ? new Intl.DateTimeFormat("en-US", { timeZone: AIRING_TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(r.next)) : null;
      return <article className="analist-card" key={r.id}>
        <div className="analist-main">
          <div className="analist-cover">{r.cover ? <img src={r.cover} alt={`Portada de ${r.title}`} loading="lazy" /> : <CalendarDays />}</div>
          <div className="analist-copy">
            <h3>{r.title}</h3><p>Temporada {r.season} · {status}</p>
            <span className="analist-status" data-scheduled={Boolean(r.next)}>{r.next ? "Programada" : "Sin horario confirmado"}</span>
            <strong className="analist-progress-label">{r.current} / {r.total ?? "—"} capítulos</strong>
            <progress aria-label={`Capítulos actuales de ${r.title}`} max={Math.max(r.total ?? 1, r.current, 1)} value={r.total === null ? 0 : r.current} />
            <span className="analist-pending">{r.pending === null ? "Total sin confirmar" : r.pending ? `${r.pending} capítulo${r.pending === 1 ? "" : "s"} pendiente${r.pending === 1 ? "" : "s"} de encontrar` : "Capítulos completos"}</span>
          </div>
        </div>
        <div className="analist-counts"><span>Actuales <b>{r.current}</b></span><span>Encontrados <b>{r.found}</b></span><span>Totales <b>{r.total ?? "—"}</b></span></div>
        <div className="analist-next"><CalendarDays /><div><span>Próximo escaneo</span><strong>{day ? <><span className="capitalize">{day}</span> · {hour}</> : "Horario sin confirmar"}</strong></div><Clock /></div>
        <div className="analist-footer"><span>{r.schedule?.metadata_source ?? "Pendiente de investigación"}{r.schedule?.last_attempt_at ? ` · Última revisión ${new Date(r.schedule.last_attempt_at).toLocaleDateString("es-HN", { timeZone: AIRING_TIME_ZONE })}` : ""}</span><Button variant="ghost" size="icon" title={`Consultar emisión de ${r.title}`} aria-label={`Consultar emisión de ${r.title}`} disabled={busy !== null} onClick={() => void run(r.id, "research")}>{busy === r.id ? <Loader2 className="spin" /> : <RefreshCw />}</Button><Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void run(r.id, "scan")}>Revisar</Button></div>
        {(r.schedule?.last_error || r.schedule?.research_error) && <p className="analist-error" role="status">{r.schedule.last_error || r.schedule.research_error}</p>}
      </article>;
    })}</div>
  </section>;
}