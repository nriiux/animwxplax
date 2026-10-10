import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Loader2, Search } from "@/components/app-icons";
import { JimovPanel } from "@/components/admin-jimov";
import { apiImportChunk, apiReject, apiSearch } from "@/lib/animeav.functions";

type Season = { slug: string; title: string; cover: string | null; type: string; episodes: number; verified: boolean; added: boolean };
type Group = { key: string; title: string; cover: string | null; seasons: Season[]; rejected: boolean };
type SeasonState = { status: "idle" | "working" | "ok" | "error"; text?: string };

export function ApiTab({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const search = useServerFn(apiSearch);
  const [q, setQ] = useState("");
  const [state, setState] = useState<{ loading: boolean; groups: Group[] | null; error?: string | undefined; hidden?: number | undefined }>({ loading: false, groups: null });
  const reqId = useRef(0);

  const run = async (term: string, includeRejected = false) => {
    if (!term.trim()) return setState({ loading: false, groups: null });
    const id = ++reqId.current;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    try {
      const r = await search({ data: { token, q: term, includeRejected } });
      if (id !== reqId.current) return;
      if (!r.ok) setState({ loading: false, groups: null, error: `${r.error}. No se muestran datos.` });
      else setState({ loading: false, groups: r.groups as Group[], hidden: r.hidden });
    } catch (e) {
      if (/Unauthorized|expired/i.test((e as Error).message)) onAuthError();
      if (id === reqId.current) setState({ loading: false, groups: null, error: "La API no responde. Inténtalo de nuevo." });
    }
  };

  useEffect(() => {
    const t = setTimeout(() => void run(q), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <>
    <JimovPanel token={token} onAuthError={onAuthError} />
    <section className="settings-section">
      <h2>Buscar en AnimeAV</h2>
      <form className="admin-form" onSubmit={(e) => { e.preventDefault(); void run(q, true); }}>
        <input className="admin-input" type="search" placeholder="Ej. Jujutsu Kaisen temporada 2" value={q} onChange={(e) => setQ(e.target.value)} autoCorrect="off" />
      </form>
      {state.loading && <p className="catalog-note"><Loader2 className="animate-spin" /> Buscando y detectando temporadas…</p>}
      {state.error && <p className="admin-error">{state.error}</p>}
      {!state.loading && state.groups?.length === 0 && <p className="catalog-note">Sin resultados para «{q}».</p>}
      {!!state.hidden && <p className="admin-hint">{state.hidden} resultado(s) rechazado(s) ocultos. Pulsa Intro para verlos.</p>}
      <div className="api-groups">
        {state.groups?.map((g) => (
          <ApiGroup key={g.key} group={g} token={token} onRejected={() => setState((s) => ({ ...s, groups: s.groups?.filter((x) => x.key !== g.key) ?? null }))} />
        ))}
      </div>
    </section>
    </>
  );
}

function ApiGroup({ group, token, onRejected }: { group: Group; token: string; onRejected: () => void }) {
  const importChunk = useServerFn(apiImportChunk);
  const reject = useServerFn(apiReject);
  const [sel, setSel] = useState(() => new Set(group.seasons.filter((s) => !s.added && s.verified).map((s) => s.slug)));
  const [st, setSt] = useState<Record<string, SeasonState>>({});
  const [added, setAdded] = useState(() => new Set(group.seasons.filter((s) => s.added).map((s) => s.slug)));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const verified = group.seasons.filter((s) => s.verified).length;
  const tvSeasons = group.seasons.filter((s) => /tv/i.test(s.type));
  const seasonNo = (slug: string) => {
    const i = tvSeasons.findIndex((s) => s.slug === slug);
    return i >= 0 ? i + 1 : tvSeasons.length + 1 + group.seasons.filter((s) => !/tv/i.test(s.type)).findIndex((s) => s.slug === slug);
  };

  const add = async (only?: string[]) => {
    const list = group.seasons.filter((s) => (only ? only.includes(s.slug) : sel.has(s.slug)) && !added.has(s.slug));
    if (!list.length) return;
    setBusy(true); setMsg("");
    let ok = 0, bad = 0;
    for (const s of list) {
      setSt((p) => ({ ...p, [s.slug]: { status: "working", text: "Iniciando…" } }));
      try {
        let from = 0; const failed: number[] = [];
        for (;;) {
          const r = await importChunk({ data: { token, groupKey: group.key, groupTitle: group.title, slug: s.slug, season: seasonNo(s.slug), from } });
          failed.push(...r.failed);
          setSt((p) => ({ ...p, [s.slug]: { status: "working", text: `${r.next}/${r.total} capítulos` } }));
          if (r.done) break;
          from = r.next;
        }
        ok++;
        setAdded((p) => new Set(p).add(s.slug));
        setSt((p) => ({ ...p, [s.slug]: { status: "ok", text: failed.length ? `Agregada · sin video: ${failed.join(", ")}` : "Agregada" } }));
      } catch (e) {
        bad++;
        setSt((p) => ({ ...p, [s.slug]: { status: "error", text: (e as Error).message || "Falló" } }));
      }
    }
    setBusy(false);
    setMsg(bad ? `${ok} agregada(s), ${bad} con error. Puedes reintentar.` : `${ok} temporada(s) guardada(s). Ya aparecen en Inicio.`);
  };

  const doReject = async () => {
    setBusy(true);
    try { await reject({ data: { token, groupKey: group.key, title: group.title, slugs: group.seasons.map((s) => s.slug) } }); onRejected(); }
    catch { setMsg("No se pudo registrar el rechazo"); setBusy(false); }
  };

  const failed = Object.entries(st).filter(([, v]) => v.status === "error").map(([k]) => k);
  const allAdded = group.seasons.every((s) => added.has(s.slug));
  return (
    <article className="api-group">
      <header>
        {group.cover ? <img src={group.cover} alt="" loading="lazy" /> : <div className="api-ph"><Search /></div>}
        <div>
          <h3>{group.title}</h3>
          <p>{verified} {verified === 1 ? "temporada encontrada" : "temporadas encontradas"} · AnimeAV</p>
          {allAdded && <span className="api-badge">Ya agregada</span>}
          {group.rejected && <span className="api-badge api-badge-muted">Rechazada antes</span>}
        </div>
      </header>
      <ul>
        {group.seasons.map((s) => {
          const ss = st[s.slug];
          const isAdded = added.has(s.slug);
          return (
            <li key={s.slug}>
              <label>
                <input type="checkbox" disabled={isAdded || busy} checked={isAdded || sel.has(s.slug)} onChange={(e) => setSel((p) => { const n = new Set(p); if (e.target.checked) n.add(s.slug); else n.delete(s.slug); return n; })} />
                {s.cover && <img src={s.cover} alt="" loading="lazy" />}
                <span>
                  <b>{s.title}</b>
                  <small>{/tv/i.test(s.type) ? `Temporada ${seasonNo(s.slug)}` : `${s.type} · revisar`} · {s.episodes} cap.{!s.verified && " · sin verificar"}</small>
                  {isAdded && !ss && <small className="api-ok">Ya está en la app</small>}
                  {ss?.text && <small className={ss.status === "error" ? "api-err" : ss.status === "ok" ? "api-ok" : ""}>{ss.text}</small>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {msg && <p className={failed.length ? "admin-error" : "admin-ok"}>{msg}</p>}
      <div className="api-actions">
        <button type="button" className="admin-button" disabled={busy || allAdded || ![...sel].some((x) => !added.has(x))} onClick={() => void add()}>{busy ? "Agregando…" : "Agregar"}</button>
        {failed.length > 0 && !busy && <button type="button" className="admin-button" onClick={() => void add(failed)}>Reintentar</button>}
        <button type="button" className="admin-button api-reject" disabled={busy} onClick={() => void doReject()}>Rechazar</button>
      </div>
    </article>
  );
}
