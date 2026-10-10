import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Loader2, Search } from "@/components/app-icons";
import { jimovImportChunk, jimovProviders, jimovSaveProvider, jimovSearch, jimovTest } from "@/lib/jimov.functions";

type P = { id: string; name: string; base_url: string; provider_path: string; audio: string; priority: number; active: boolean; last_status: string; last_checked_at: string | null };
type L = { id: string; provider: string | null; endpoint: string; status: number | null; latency_ms: number | null; note: string | null; created_at: string };
type R = { name: string; image: string | null; slug: string; added: boolean };

const AUDIO: Record<string, string> = { latino: "Audio latino", "sub-es": "Sub español", "dub-en": "Dub inglés" };
const STATUS: Record<string, string> = { up: "Operativa", down: "Caída", unchecked: "Sin verificar" };

export function useJimovProviders(token: string, onAuthError: () => void) {
  const list = useServerFn(jimovProviders);
  const [providers, setProviders] = useState<P[]>([]);
  const [logs, setLogs] = useState<L[]>([]);
  const reload = async () => {
    try { const r = await list({ data: { token } }); setProviders(r.providers as P[]); setLogs(r.logs as L[]); }
    catch (e) { if (/Unauthorized|expired/i.test((e as Error).message)) onAuthError(); }
  };
  useEffect(() => { void reload(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  return { providers, logs, reload, searchable: providers.filter((p) => p.active && p.provider_path !== "anikoto") };
}

export const audioLabel = (a: string) => AUDIO[a] ?? a;

export function ProvidersPanel({ token, providers, logs, reload }: { token: string; providers: P[]; logs: L[]; reload: () => void }) {
  return (
    <details className="api-tools">
      <summary>Proveedores y registro</summary>
      <div className="api-groups">
        {providers.map((p) => <ProviderCard key={p.id} p={p} token={token} onChange={reload} />)}
      </div>
      <ul className="api-log">
        {logs.map((l) => (
          <li key={l.id}><b className={l.status && l.status < 400 && !l.note ? "api-ok" : "api-err"}>{l.status ?? "—"}</b> <small>{l.latency_ms ?? 0} ms · {new Date(l.created_at).toLocaleTimeString()}</small><br /><small>{l.provider} {l.endpoint}{l.note ? ` · ${l.note}` : ""}</small></li>
        ))}
      </ul>
    </details>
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
        <button type="button" className="admin-button" disabled={busy} onClick={() => void run(() => test({ data: { token, id: p.id } }))}>{busy ? "Probando…" : "Probar"}</button>
        <button type="button" className="admin-button" disabled={busy} onClick={() => (open ? void run(async () => { await save({ data: { token, id: p.id, ...f } }); setOpen(false); }) : setOpen(true))}>{open ? "Guardar" : "Editar"}</button>
      </div>
    </article>
  );
}

/** Results for one JIMOV provider for an already-debounced query. */
export function JimovResults({ token, provider, q, onCount }: { token: string; provider: P; q: string; onCount: (n: number) => void }) {
  const search = useServerFn(jimovSearch);
  const importChunk = useServerFn(jimovImportChunk);
  type S = { name: string; image: string | null; slug: string; type: string; episodes: number; added: boolean; season: number | null };
  type G = { key: string; title: string; cover: string | null; seasons: S[] };
  const [st, setSt] = useState<{ loading: boolean; groups: G[] | null; error?: string }>({ loading: false, groups: null });
  const [rows, setRows] = useState<Record<string, string>>({});
  const reqId = useRef(0);

  useEffect(() => {
    const id = ++reqId.current;
    setSt({ loading: !!q, groups: null }); onCount(0);
    if (!q) return;
    search({ data: { token, providerId: provider.id, q } })
      .then((r) => { if (id !== reqId.current) return; setSt(r.ok ? { loading: false, groups: r.groups } : { loading: false, groups: null, error: r.error }); onCount(r.ok ? r.groups.length : 0); })
      .catch(() => { if (id === reqId.current) setSt({ loading: false, groups: null, error: "No responde" }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, provider.id]);

  const add = async (r: S) => {
    let from = 0; const failed: number[] = [];
    try {
      for (;;) {
        setRows((p) => ({ ...p, [r.slug]: from ? `${from}/${r.episodes} capítulos…` : "Iniciando…" }));
        const x = await importChunk({ data: { token, providerId: provider.id, slug: r.slug, season: r.season ?? 1, from } });
        failed.push(...x.failed);
        if (x.done) break;
        from = x.next;
      }
      setRows((p) => ({ ...p, [r.slug]: failed.length ? `Agregada · sin video: ${failed.join(", ")}` : "Agregada" }));
    } catch (e) { setRows((p) => ({ ...p, [r.slug]: `Error: ${(e as Error).message}` })); }
  };

  return (
    <section className="api-sec">
      <h3><span>{provider.name.replace(/^JIMOV · /, "")} · {audioLabel(provider.audio)}</span>{st.loading ? <Loader2 className="animate-spin" /> : <span>{st.groups?.length ?? 0}</span>}</h3>
      {st.loading && <p className="catalog-note">Detectando temporadas y capítulos…</p>}
      {st.error && <p className="admin-error">{st.error}</p>}
      {st.groups?.length === 0 && <p className="catalog-note">Sin resultados.</p>}
      <div className="api-groups">
        {st.groups?.map((g) => {
          const total = g.seasons.reduce((n, s) => n + s.episodes, 0);
          const tv = g.seasons.filter((s) => s.season).length;
          return (
            <article className="api-group" key={g.key}>
              <header>
                {g.cover ? <img src={g.cover} alt="" loading="lazy" /> : <div className="api-ph"><Search /></div>}
                <div>
                  <h3>{g.title}</h3>
                  <p>{tv} {tv === 1 ? "temporada" : "temporadas"} · {total} cap. · {provider.name.replace(/^JIMOV · /, "")}</p>
                </div>
              </header>
              {g.seasons.map((r) => {
                const s = rows[r.slug];
                const working = !!s && !s.startsWith("Error") && !s.startsWith("Agregada");
                return (
                  <div className="api-row" key={r.slug}>
                    {r.image ? <img src={r.image} alt="" loading="lazy" /> : <div className="api-ph"><Search /></div>}
                    <span>
                      <b>{r.name}</b>
                      <small>{r.season ? `Temporada ${r.season}` : `${r.type || "Especial"} · revisar`} · {r.episodes} cap.</small>
                      {(s || r.added) && <small className={s?.startsWith("Error") ? "api-err" : "api-ok"}>{s ?? "Ya está en la app"}</small>}
                    </span>
                    <button type="button" className="admin-button" disabled={working || s?.startsWith("Agregada") || !r.episodes} onClick={() => void add(r)}>
                      {working ? <Loader2 className="animate-spin" /> : r.added ? "Actualizar" : "Agregar"}
                    </button>
                  </div>
                );
              })}
            </article>
          );
        })}
      </div>
    </section>
  );
}
