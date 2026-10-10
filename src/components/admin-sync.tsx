import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "@/components/app-icons";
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
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [eps, setEps] = useState<Record<string, Eps>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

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

  const startSelect = () => { setDraft(new Set((rows ?? []).filter((r) => r.auto).map((r) => r.id))); setSelecting(true); };
  const commit = async () => {
    if (!rows) return;
    setBusy("save");
    try {
      const on = rows.filter((r) => draft.has(r.id) && !r.auto).map((r) => r.id);
      const off = rows.filter((r) => !draft.has(r.id) && r.auto).map((r) => r.id);
      await save({ data: { token, ids: on, auto: true } });
      await save({ data: { token, ids: off, auto: false } });
      setSelecting(false); setMsg(`${draft.size} series se escanearán cada 5 horas.`); await load();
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
        <div><h2>Sincronizar</h2><p className="admin-hint">{marked} series marcadas · se revisan cada 5 horas</p></div>
        {selecting ? (
          <div className="sync-actions">
            <button className="admin-button ghost" onClick={() => setSelecting(false)}>Cancelar</button>
            <button className="admin-button" disabled={busy === "save"} onClick={commit}>{busy === "save" ? "Guardando…" : `Guardar (${draft.size})`}</button>
          </div>
        ) : <button className="admin-button" onClick={startSelect} disabled={!rows?.length}>Seleccionar</button>}
      </div>
      {msg && <p className="admin-ok">{msg}</p>}
      {!rows && <p className="catalog-note"><Loader2 className="spin" /> Cargando…</p>}
      {rows?.length === 0 && <p className="catalog-note">Aún no hay series.</p>}
      <div className="sync-list">
        {rows?.map((r) => {
          const checked = selecting ? draft.has(r.id) : r.auto;
          return (
            <div key={r.id} className="sync-item" data-on={checked}>
              <div className="sync-row">
                <button className="sync-cover" aria-label={`Ver episodios de ${r.title}`} onClick={() => selecting ? setDraft((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; }) : void toggleOpen(r.id)}>
                  {r.cover ? <img src={r.cover} alt="" loading="lazy" /> : <span />}
                  {selecting && <i className="sync-check" data-on={checked}>{checked ? "✓" : ""}</i>}
                </button>
                <div className="sync-copy">
                  <strong>{r.title}</strong>
                  <span>{r.episodes} episodios{r.auto ? " · Auto 5 h" : ""}</span>
                  {r.last && <span>Última revisión: {new Date(r.last).toLocaleString()}</span>}
                </div>
                {!selecting && r.auto && (
                  <button className="admin-button ghost sync-now" disabled={busy === r.id} onClick={() => scanNow(r.id)}>{busy === r.id ? "…" : "Revisar"}</button>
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
    </section>
  );
}
