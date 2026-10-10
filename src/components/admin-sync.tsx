import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "@/components/app-icons";
import { IcCheck, IcSearch } from "@/components/admin-icons";
import { listSyncSeries, setAutoSync, syncSeriesNow } from "@/lib/admin.functions";
import { getCatalogItem } from "@/lib/catalog.functions";

type Row = Awaited<ReturnType<typeof listSyncSeries>>[number];
type Eps = { id: string; season: number | null; chapter: number }[];

export function SyncTab({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const list = useServerFn(listSyncSeries);
  const save = useServerFn(setAutoSync);
  const now = useServerFn(syncSeriesNow);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [draft, setDraft] = useState<Map<string, number[]>>(new Map());
  const [ask, setAsk] = useState<{ id: string; title: string; days: number[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [eps, setEps] = useState<Record<string, Eps>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");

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

  const startSelect = () => { setDraft(new Map((rows ?? []).filter((r) => r.auto).map((r) => [r.id, r.days]))); setSelecting(true); };
  const commit = async () => {
    if (!rows) return;
    setBusy("save");
    try {
      const groups = new Map<string, string[]>();
      for (const [id, d] of draft) { const k = [...d].sort().join(","); groups.set(k, [...(groups.get(k) ?? []), id]); }
      for (const [k, ids] of groups) await save({ data: { token, ids, auto: true, days: k ? k.split(",").map(Number) : [] } });
      const off = rows.filter((r) => !draft.has(r.id) && r.auto).map((r) => r.id);
      await save({ data: { token, ids: off, auto: false } });
      setSelecting(false); setMsg(`${draft.size} series se escanearán en el día elegido.`); await load();
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const scanNow = async (id: string) => {
    setBusy(id);
    try { const r = await now({ data: { token, id } }); setMsg(r.error ? `Error: ${r.error}` : r.added ? `${r.added} capítulos nuevos agregados.` : "Sin capítulos nuevos."); await load(); setEps((m) => { const n = { ...m }; delete n[id]; return n; }); }
    catch (e) { fail(e); } finally { setBusy(null); }
  };

  const marked = (rows ?? []).filter((r) => r.auto).length;
  return (
    <section className="settings-section sync-tab">
      <div className="sync-head">
        <div><h2>Sincronizar</h2><p className="admin-hint">{marked} series marcadas · se revisan solo el día elegido</p></div>
        {selecting ? (
          <div className="sync-actions">
            <button className="sync-pill" onClick={() => setSelecting(false)}>Cancelar</button>
            <button className="sync-pill" data-primary disabled={busy === "save"} onClick={commit}><IcCheck />{busy === "save" ? "…" : draft.size}</button>
          </div>
        ) : <button className="sync-pill" onClick={startSelect} disabled={!rows?.length}>Seleccionar</button>}
      </div>
      <label className="sync-search"><IcSearch /><input type="search" placeholder="Buscar serie" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {msg && <p className="admin-ok">{msg}</p>}
      {!rows && <p className="catalog-note"><Loader2 className="spin" /> Cargando…</p>}
      {rows?.length === 0 && <p className="catalog-note">Aún no hay series.</p>}
      <div className="sync-list">
        {rows?.filter((r) => r.title.toLowerCase().includes(q.trim().toLowerCase())).map((r) => {
          const checked = selecting ? draft.has(r.id) : r.auto;
          return (
            <div key={r.id} className="sync-item" data-on={checked}>
              <div className="sync-row">
                <button className="sync-cover" aria-label={`Ver episodios de ${r.title}`} onClick={() => selecting ? (draft.has(r.id) ? setDraft((s) => { const n = new Map(s); n.delete(r.id); return n; }) : setAsk({ id: r.id, title: r.title, days: r.days.length ? r.days : [6] })) : void toggleOpen(r.id)}>
                  {r.cover ? <img src={r.cover} alt="" loading="lazy" /> : <span />}
                  {selecting && <i className="sync-check" data-on={checked}>{checked ? <IcCheck /> : null}</i>}
                </button>
                <div className="sync-copy">
                  <strong>{r.title}</strong>
                  <span>{r.episodes} episodios{(selecting ? draft.has(r.id) : r.auto) ? ` · ${dayLabel(selecting ? draft.get(r.id)! : r.days)}` : ""}</span>
                  {r.last && <span>Última revisión: {new Date(r.last).toLocaleString()}</span>}
                </div>
                {!selecting && r.auto && (
                  <button className="sync-pill sync-now" disabled={busy === r.id} onClick={() => scanNow(r.id)}>{busy === r.id ? "…" : "Revisar"}</button>
                )}
              </div>
              {open === r.id && !selecting && (
                <div className="sync-eps">
                  {!eps[r.id] ? <span className="catalog-note">Cargando…</span> : eps[r.id]!.length === 0 ? <span className="catalog-note">Sin episodios.</span> :
                    eps[r.id]!.map((e) => <span key={e.id} className="sync-ep">T{e.season ?? 1} · Cap {e.chapter}</span>)}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {ask && (
        <div className="sync-modal" role="dialog" aria-modal="true" onClick={() => setAsk(null)}>
          <div className="sync-sheet" onClick={(e) => e.stopPropagation()}>
            <strong>¿Qué día se escanea?</strong>
            <span className="sync-sub">{ask.title}</span>
            <div className="sync-days">
              {DAYS.map((d, i) => (
                <button key={d} data-on={ask.days.includes(i)} onClick={() => setAsk({ ...ask, days: ask.days.includes(i) ? ask.days.filter((x) => x !== i) : [...ask.days, i] })}>{d}</button>
              ))}
            </div>
            <div className="sync-actions">
              <button className="sync-pill" onClick={() => setAsk(null)}>Cancelar</button>
              <button className="sync-pill" data-primary disabled={!ask.days.length} onClick={() => { setDraft((s) => new Map(s).set(ask.id, ask.days)); setAsk(null); }}>Confirmar</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
function dayLabel(days: number[]) {
  if (!days.length || days.length === 7) return "Todos los días";
  return [...days].sort().map((d) => DAYS[d]!.slice(0, 3)).join(", ");
}
