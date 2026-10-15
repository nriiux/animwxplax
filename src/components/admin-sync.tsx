import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "@/components/app-icons";
import { IcSearch } from "@/components/admin-icons";
import { listSyncSeries, setAutoSync, syncSeriesNow } from "@/lib/admin.functions";
import { getCatalogItem } from "@/lib/catalog.functions";

type Row = Awaited<ReturnType<typeof listSyncSeries>>[number];
type Eps = { id: string; season: number | null; chapter: number }[];
type Sort = "marked" | "az" | "eps" | "recent";

// Monday-first week order; values are JS weekdays (0 = Sunday).
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const SORTS: { id: Sort; label: string }[] = [
  { id: "marked", label: "Programadas" },
  { id: "az", label: "A–Z" },
  { id: "eps", label: "Episodios" },
  { id: "recent", label: "Revisión" },
];

export function SyncTab({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const list = useServerFn(listSyncSeries);
  const save = useServerFn(setAutoSync);
  const now = useServerFn(syncSeriesNow);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [eps, setEps] = useState<Record<string, Eps>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("marked");

  const fail = useCallback((e: unknown) => { if (/Unauthorized|expired/i.test((e as Error).message)) onAuthError(); else setMsg((e as Error).message); }, [onAuthError]);
  const load = useCallback(async () => { try { setRows(await list({ data: { token } })); } catch (e) { fail(e); } }, [list, token, fail]);
  useEffect(() => { void load(); }, [load]);

  const toggleOpen = async (id: string) => {
    if (open === id) return setOpen(null);
    setOpen(id);
    if (!eps[id]) {
      const r = await getCatalogItem({ data: { id } }).catch(() => null);
      setEps((m) => ({ ...m, [id]: (r?.episodes ?? []) as unknown as Eps }));
    }
  };

  // Tapping a day saves instantly (optimistic); removing the last day turns auto-sync off.
  const toggleDay = (r: Row, d: number) => {
    const cur = r.auto ? r.days : [];
    const days = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort();
    const auto = days.length > 0;
    setRows((rs) => rs?.map((x) => (x.id === r.id ? { ...x, auto, days } : x)) ?? rs);
    save({ data: auto ? { token, ids: [r.id], auto: true, days } : { token, ids: [r.id], auto: false } })
      .then(() => setMsg(auto ? `${r.title}: ${dayLabel(days)}` : `${r.title}: sin programar`))
      .catch((e) => { fail(e); void load(); });
  };

  const scanNow = async (id: string) => {
    setBusy(id);
    try { const r = await now({ data: { token, id } }); setMsg(r.error ? `Error: ${r.error}` : r.added ? `${r.added} capítulos nuevos agregados.` : "Sin capítulos nuevos."); await load(); setEps((m) => { const n = { ...m }; delete n[id]; return n; }); }
    catch (e) { fail(e); } finally { setBusy(null); }
  };

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const out = (rows ?? []).filter((r) => r.title.toLowerCase().includes(t));
    const az = (a: Row, b: Row) => a.title.localeCompare(b.title);
    if (sort === "az") out.sort(az);
    else if (sort === "eps") out.sort((a, b) => b.episodes - a.episodes || az(a, b));
    else if (sort === "recent") out.sort((a, b) => (b.last ? Date.parse(b.last) : 0) - (a.last ? Date.parse(a.last) : 0) || az(a, b));
    else out.sort((a, b) => Number(b.auto) - Number(a.auto) || az(a, b));
    return out;
  }, [rows, q, sort]);

  const marked = (rows ?? []).filter((r) => r.auto).length;
  return (
    <section className="settings-section sync-tab">
      <div className="sync-head">
        <div><h2>Sincronizar</h2><p className="admin-hint">{marked} programadas · toca un día para guardarlo al instante</p></div>
      </div>
      <label className="sync-search"><IcSearch /><input type="search" placeholder="Buscar serie" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="sync-sorts" role="tablist">
        {SORTS.map((s) => <button key={s.id} role="tab" data-on={sort === s.id} onClick={() => setSort(s.id)}>{s.label}</button>)}
      </div>
      {msg && <p className="admin-ok">{msg}</p>}
      {!rows && <p className="catalog-note"><Loader2 className="spin" /> Cargando…</p>}
      {rows?.length === 0 && <p className="catalog-note">Aún no hay series.</p>}
      <div className="sync-list">
        {shown.map((r) => (
          <div key={r.id} className="sync-item" data-on={r.auto}>
            <div className="sync-row">
              <button className="sync-cover" aria-label={`Ver episodios de ${r.title}`} onClick={() => void toggleOpen(r.id)}>
                {r.cover ? <img src={r.cover} alt="" loading="lazy" /> : <span />}
              </button>
              <div className="sync-copy">
                <strong>{r.title}</strong>
                <span>{r.episodes} episodios · {r.auto ? dayLabel(r.days) : "Sin programar"}</span>
                {r.last && <span>Revisado {new Date(r.last).toLocaleDateString()}</span>}
              </div>
              {r.auto && <button className="sync-pill sync-now" disabled={busy === r.id} onClick={() => scanNow(r.id)}>{busy === r.id ? "…" : "Revisar"}</button>}
            </div>
            <div className="sync-week" aria-label="¿Qué día se escanea?">
              {WEEK.map((d) => (
                <button key={d} title={DAYS[d]} data-on={r.auto && r.days.includes(d)} onClick={() => toggleDay(r, d)}>{DAYS[d]!.slice(0, 2)}</button>
              ))}
            </div>
            {open === r.id && (
              <div className="sync-eps">
                {!eps[r.id] ? <span className="catalog-note">Cargando…</span> : eps[r.id]!.length === 0 ? <span className="catalog-note">Sin episodios.</span> :
                  eps[r.id]!.map((e) => <span key={e.id} className="sync-ep">T{e.season ?? 1} · Cap {e.chapter}</span>)}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function dayLabel(days: number[]) {
  if (!days.length || days.length === 7) return "Todos los días";
  return WEEK.filter((d) => days.includes(d)).map((d) => DAYS[d]!.slice(0, 3)).join(", ");
}
