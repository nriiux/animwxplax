import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Loader2, Search } from "@/components/app-icons";
import { jimovImportChunk, jimovProviders, jimovSaveProvider, jimovSearch, jimovTest } from "@/lib/jimov.functions";

type P = { id: string; name: string; base_url: string; provider_path: string; audio: string; priority: number; active: boolean; last_status: string; last_checked_at: string | null };
type L = { id: string; provider: string | null; endpoint: string; status: number | null; latency_ms: number | null; note: string | null; created_at: string };
type R = { name: string; image: string | null; slug: string; added: boolean };

const AUDIO: Record<string, string> = { latino: "Audio latino", "sub-es": "Sub español", "dub-en": "Dub inglés" };
const STATUS: Record<string, string> = { up: "Operativa", down: "Caída", unchecked: "Sin verificar" };

export function JimovPanel({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const list = useServerFn(jimovProviders);
  const [providers, setProviders] = useState<P[]>([]);
  const [logs, setLogs] = useState<L[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const reload = async () => {
    try { const r = await list({ data: { token } }); setProviders(r.providers as P[]); setLogs(r.logs as L[]); }
    catch (e) { if (/Unauthorized|expired/i.test((e as Error).message)) onAuthError(); }
  };
  useEffect(() => { void reload(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const searchable = providers.filter((p) => p.active && p.provider_path !== "anikoto");

  return (
    <section className="settings-section">
      <h2>JIMOV API · Español</h2>
      <div className="api-groups">
        {providers.map((p) => <ProviderCard key={p.id} p={p} token={token} onChange={reload} />)}
      </div>
      {searchable.length > 0 && <JimovSearch token={token} providers={searchable} onDone={reload} />}
      <button type="button" className="admin-button" onClick={() => setShowLogs((v) => !v)}>{showLogs ? "Ocultar registro" : `Registro de llamadas (${logs.length})`}</button>
      {showLogs && (
        <ul className="api-log">
          {logs.map((l) => (
            <li key={l.id}><b className={l.status && l.status < 400 && !l.note ? "api-ok" : "api-err"}>{l.status ?? "—"}</b> <small>{l.latency_ms ?? 0} ms · {new Date(l.created_at).toLocaleTimeString()}</small><br /><small>{l.provider} {l.endpoint}{l.note ? ` · ${l.note}` : ""}</small></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ProviderCard({ p, token, onChange }: { p: P; token: string; onChange: () => void }) {
  const test = useServerFn(jimovTest);
  const save = useServerFn(jimovSaveProvider);
  const [f, setF] = useState({ base_url: p.base_url, provider_path: p.provider_path, priority: p.priority, active: p.active });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setMsg(""); try { await fn(); onChange(); } catch (e) { setMsg((e as Error).message); } setBusy(false); };
  return (
    <article className="api-group">
      <header>
        <div className="api-ph"><Search /></div>
        <div>
          <h3>{p.name}</h3>
          <p>{AUDIO[p.audio] ?? p.audio} · prioridad {p.priority}{p.active ? "" : " · inactiva"}</p>
          <span className={`api-badge ${p.last_status === "up" ? "" : "api-badge-muted"}`}>{STATUS[p.last_status] ?? p.last_status}</span>
          {p.last_checked_at && <p><small>Verificada {new Date(p.last_checked_at).toLocaleString()}</small></p>}
        </div>
      </header>
      {open && (
        <div className="admin-form">
          <input className="admin-input" value={f.base_url} onChange={(e) => setF({ ...f, base_url: e.target.value })} placeholder="Base URL" />
          <select className="admin-input" value={f.provider_path} onChange={(e) => setF({ ...f, provider_path: e.target.value })}>
            {["animelatinohd", "tioanime", "animeflv", "anikoto"].map((x) => <option key={x}>{x}</option>)}
          </select>
          <input className="admin-input" type="number" min={1} max={99} value={f.priority} onChange={(e) => setF({ ...f, priority: Number(e.target.value) || 1 })} />
          <label><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Activa</label>
        </div>
      )}
      {msg && <p className="admin-error">{msg}</p>}
      <div className="api-actions">
        <button type="button" className="admin-button" disabled={busy} onClick={() => void run(() => test({ data: { token, id: p.id } }))}>{busy ? "Probando…" : "Probar conexión"}</button>
        <button type="button" className="admin-button" disabled={busy} onClick={() => (open ? void run(async () => { await save({ data: { token, id: p.id, ...f } }); setOpen(false); }) : setOpen(true))}>{open ? "Guardar" : "Editar"}</button>
      </div>
    </article>
  );
}

function JimovSearch({ token, providers, onDone }: { token: string; providers: P[]; onDone: () => void }) {
  const search = useServerFn(jimovSearch);
  const importChunk = useServerFn(jimovImportChunk);
  const [pid, setPid] = useState(providers[0]!.id);
  const [q, setQ] = useState("");
  const [st, setSt] = useState<{ loading: boolean; results: R[] | null; error?: string }>({ loading: false, results: null });
  const [rows, setRows] = useState<Record<string, string>>({});
  const reqId = useRef(0);

  useEffect(() => {
    const term = q.trim();
    const id = ++reqId.current;
    // Each new query replaces previous results instead of accumulating them.
    setSt({ loading: !!term, results: null });
    if (!term) return;
    const t = setTimeout(async () => {
      try {
        const r = await search({ data: { token, providerId: pid, q: term } });
        if (id !== reqId.current) return;
        setSt(r.ok ? { loading: false, results: r.results } : { loading: false, results: null, error: r.error });
      } catch { if (id === reqId.current) setSt({ loading: false, results: null, error: "La API no responde" }); }
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, pid]);

  const add = async (r: R) => {
    let from = 0; const failed: number[] = [];
    try {
      for (;;) {
        setRows((p) => ({ ...p, [r.slug]: from ? `${from} capítulos…` : "Iniciando…" }));
        const x = await importChunk({ data: { token, providerId: pid, slug: r.slug, season: 1, from } });
        failed.push(...x.failed);
        if (x.done) break;
        from = x.next;
      }
      setRows((p) => ({ ...p, [r.slug]: failed.length ? `Agregada · sin video: ${failed.join(", ")}` : "Agregada" }));
      onDone();
    } catch (e) { setRows((p) => ({ ...p, [r.slug]: `Error: ${(e as Error).message}` })); }
  };

  return (
    <div className="admin-form">
      <select className="admin-input" value={pid} onChange={(e) => setPid(e.target.value)}>
        {providers.map((p) => <option key={p.id} value={p.id}>{p.name} · {AUDIO[p.audio] ?? p.audio}</option>)}
      </select>
      <input className="admin-input" type="search" placeholder="Buscar serie en JIMOV" value={q} onChange={(e) => setQ(e.target.value)} autoCorrect="off" />
      {st.loading && <p className="catalog-note"><Loader2 className="animate-spin" /> Buscando…</p>}
      {st.error && <p className="admin-error">{st.error}</p>}
      {st.results?.length === 0 && <p className="catalog-note">Sin resultados.</p>}
      {!!st.results?.length && (
        <article className="api-group">
          <ul>
            {st.results.map((r) => (
              <li key={r.slug}>
                <label>
                  {r.image && <img src={r.image} alt="" loading="lazy" />}
                  <span>
                    <b>{r.name}</b>
                    <small className={rows[r.slug]?.startsWith("Error") ? "api-err" : "api-ok"}>{rows[r.slug] ?? (r.added ? "Ya está en la app" : "")}</small>
                  </span>
                  <button type="button" className="admin-button" disabled={!!rows[r.slug] && !rows[r.slug]!.startsWith("Error")} onClick={() => void add(r)}>{r.added ? "Actualizar" : "Agregar"}</button>
                </label>
              </li>
            ))}
          </ul>
        </article>
      )}
    </div>
  );
}
