import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Trash2, X, Mail, KeyRound, LogOut, History, ExternalLink, RotateCw } from "@/components/app-icons";
import { ApiTab } from "@/components/admin-api";
import { SyncTab } from "@/components/admin-sync";
import { IcAdd, IcVideo, IcRepo, IcSource, IcSeries, IcLibrary, IcMenu, IcCheck, DevBanner } from "@/components/admin-icons";
import { listContentEpisodes, deleteEpisode, deleteContent, addSeriesFromEpisode, addEpisodeUrl, listMovies, deleteAllSources, addRepository, deleteRepository, listRepositories, adminLogin, getAdminEmail, updateCredentials, deleteSource, listSources, saveSource, syncSource, } from "@/lib/admin.functions";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin — AniVell" },
      { name: "description", content: "Manage content sources and synchronization." },
      { property: "og:title", content: "Admin — AniVell" },
      { property: "og:description", content: "Manage content sources and synchronization." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

type Source = Awaited<ReturnType<typeof listSources>>[number];
const KEY = "admin-token";

function AdminPage() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => setToken(localStorage.getItem(KEY)), []);
  const logout = () => {
    localStorage.removeItem(KEY);
    setToken(null);
  };
  return (
    <div className="app-stage">
      <div className="app-frame">
      <main className="app-content admin-app">
      <div className="admin-bg" aria-hidden />
      <header className="screen-header admin-header">{token && <AdminMenu token={token} onLogout={logout} />}<h1>Admin</h1></header>
      {token ? <Panel token={token} onLogout={logout} /> : <Login onToken={(t) => { localStorage.setItem(KEY, t); setToken(t); }} />}
      </main>
      </div>
    </div>
  );
}

function Login({ onToken }: { onToken: (t: string) => void }) {
  const login = useServerFn(adminLogin);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="admin-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setErr("");
        try {
          const r = await login({ data: { email, password: pw } });
          if (r.ok) onToken(r.token); else setErr(r.error);
        } catch { setErr("No se pudo iniciar sesión"); }
        setBusy(false);
      }}
    >
      <input className="admin-input" type="email" autoComplete="username" autoCapitalize="none" placeholder="Correo del admin" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="admin-input" type="password" autoComplete="current-password" placeholder="Contraseña del admin" value={pw} onChange={(e) => setPw(e.target.value)} />
      {err && <p className="admin-error">{err}</p>}
      <button className="admin-button" disabled={busy || !pw || !email}>{busy ? "Entrando…" : "Iniciar sesión"}</button>
    </form>
  );
}

type Tab = "add" | "video" | "repos" | "sources" | "movies" | "library";

function Panel({ token, onLogout }: { token: string; onLogout: () => void }) {
  const list = useServerFn(listSources);
  const save = useServerFn(saveSource);
  const del = useServerFn(deleteSource);
  const sync = useServerFn(syncSource);
  const addRepo = useServerFn(addRepository);
  const listRepos = useServerFn(listRepositories);
  const delRepo = useServerFn(deleteRepository);
  const delAll = useServerFn(deleteAllSources);
  const [repos, setRepos] = useState<Awaited<ReturnType<typeof listRepositories>>>([]);
  const [repoUrl, setRepoUrl] = useState("");
  const [repoMsg, setRepoMsg] = useState("");
  const [tab, setTab] = useState<Tab>("video");
  const [sources, setSources] = useState<Source[]>([]);
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const dragMode = useRef<boolean | null>(null);
  const railWrap = useRef<HTMLDivElement>(null);
  const railStart = useRef<number | null>(null);
  const railBase = useRef<Set<string>>(new Set());
  const selectedRef = useRef<Set<string>>(new Set());
  selectedRef.current = selected;
  const [askDelete, setAskDelete] = useState<string[] | null>(null);
  const railY = useRef(0);
  const railRaf = useRef(0);
  const railLoop = () => {
    if (railStart.current === null) return;
    const y = railY.current, h = window.innerHeight, edge = 110;
    let v = 0;
    if (y > h - edge - 80) v = Math.min(14, ((y - (h - edge - 80)) / edge) * 14);
    else if (y < edge) v = -Math.min(14, ((edge - y) / edge) * 14);
    if (v) { window.scrollBy(0, v); railPick(y); }
    railRaf.current = requestAnimationFrame(railLoop);
  };
  const railPick = (cy: number) => {
    const y = cy + window.scrollY;
    const a = Math.min(railStart.current ?? y, y), b = Math.max(railStart.current ?? y, y);
    const rows = railWrap.current?.querySelectorAll<HTMLElement>("[data-sel-id]") ?? [];
    const n = new Set<string>();
    rows.forEach((r) => { const rc = r.getBoundingClientRect(); if (rc.bottom + window.scrollY >= a && rc.top + window.scrollY <= b) n.add(r.dataset["selId"]!); });
    selectedRef.current = n;
    setSelected(n);
    if (navigator.vibrate && n.size !== railBase.current.size) navigator.vibrate(8);
    railBase.current = n;
  };

  const guard = useCallback(async <T,>(p: Promise<T>) => {
    try { return await p; } catch (e) {
      const m = (e as Error).message;
      if (/Unauthorized|expired/i.test(m)) onLogout();
      setErr(m || "Algo salió mal");
      return null;
    }
  }, [onLogout]);

  const refresh = useCallback(async () => {
    const r = await guard(list({ data: { token } }));
    if (r) setSources(r);
    const rr = await guard(listRepos({ data: { token } }));
    if (rr) setRepos(rr);
  }, [guard, list, listRepos, token]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!sources.some((s) => s.status === "syncing")) return;
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [sources, refresh]);

  const runSync = async (id: string) => {
    setErr("");
    const p = sync({ data: { token, id } });
    setTimeout(refresh, 800);
    const r = await guard(p);
    if (r?.error) setErr(r.error);
    void refresh();
    return r;
  };

  const addAndSync = async (e: FormEvent) => {
    e.preventDefault();
    setErr(""); setOk(""); setBusy(true);
    const clean = url.trim();
    let name = clean;
    try { name = new URL(clean).hostname.replace(/^www\./, ""); } catch { /* validated server-side */ }
    const existing = sources.find((s) => s.url === clean);
    const r = existing ? { id: existing.id } : await guard(save({ data: { token, name, url: clean } }));
    if (r) {
      setUrl("");
      setOk("Escaneando… el título, la portada, la descripción y los episodios se agregan automáticamente.");
      void refresh();
      const s = await runSync(r.id);
      if (s && !s.error) setOk("Listo. El contenido ya está en la app.");
      else setOk("");
    }
    setBusy(false);
  };

  const addRepoAndSync = async (e: FormEvent) => {
    e.preventDefault();
    setErr(""); setRepoMsg("Leyendo repositorio…"); setBusy(true);
    const r = await guard(addRepo({ data: { token, url: repoUrl.trim() } }));
    if (r && !r.ok) { setErr(r.error); setRepoMsg(""); }
    if (r && r.ok) {
      setRepoUrl("");
      setRepoMsg(`${r.name} · ${r.format}: ${r.extensions} extensiones, ${r.found} fuentes, ${r.compatible} fuentes de video activadas${r.skipped ? ` (${r.skipped} manga/novela omitidas)` : ""}.`);
      await refresh();
      let i = 0;
      for (const id of r.newSourceIds) {
        i++;
        setRepoMsg((m) => m.split(" · Escaneando")[0] + ` · Escaneando fuentes ${i}/${r.newSourceIds.length}…`);
        await runSync(id);
      }
      setRepoMsg((m) => m.split(" · Escaneando")[0] + " · Listo. El contenido nuevo ya está en la app; todo se resincroniza cada 5 horas.");
    }
    setBusy(false);
  };


  return (
    <>
      <nav className="admin-bottombar" role="tablist" aria-label="Secciones">
        {([["video", "Video", IcVideo], ["library", "Biblioteca", IcLibrary], ["movies", "Series", IcSeries], ["sources", "Fuentes", IcSource], ["repos", "Sincronizar", IcRepo], ["add", "API", IcAdd]] as const).map(([k, l, I]) => (
          <button key={k} role="tab" data-active={tab === k} aria-selected={tab === k} onClick={() => { setTab(k); setErr(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}><I /><span>{l}</span></button>
        ))}
      </nav>

      <DevBanner tab={tab} title={({ video: "Escanear video", library: "Biblioteca", movies: "Series", sources: "Fuentes", repos: "Sincronizar", add: "API", } as Record<string, string>)[tab] ?? "Admin"} />

      {tab === "add" && <ApiTab token={token} onAuthError={onLogout} />}

      {tab === "repos" && <SyncTab token={token} onAuthError={onLogout} />}

      {tab === "sources" && (
        <section className="settings-section">
          <h2>Fuentes · sincronización automática cada 5 horas</h2>
          {err && <p className="admin-error">{err}</p>}
          {sources.length > 0 && (
            <div className="src-toolbar">
              <button className="src-chip" onClick={() => setSelected(selected.size === sources.length ? new Set() : new Set(sources.map((s) => s.id)))}>
                <span className="src-check" data-on={selected.size === sources.length}>{selected.size === sources.length && <IcCheck />}</span>
                {selected.size === sources.length ? "Ninguna" : "Todas"}
              </button>
              <span className="src-count">{selected.size ? `${selected.size} seleccionadas` : "Desliza para seleccionar"}</span>
              {selected.size > 0 ? (
                <button className="src-chip src-chip-danger" disabled={busy} onClick={async () => {
                  if (!confirm(`¿Eliminar ${selected.size} fuentes y su contenido?`)) return;
                  setBusy(true);
                  for (const id of selected) await guard(del({ data: { token, id } }));
                  setSelected(new Set()); setBusy(false); void refresh();
                }}><Trash2 />Eliminar</button>
              ) : (
                <button className="src-chip src-chip-ghost" disabled={busy} onClick={async () => {
                  if (!confirm(`¿Eliminar TODAS las ${sources.length} fuentes, su contenido y repositorios? No se puede deshacer.`)) return;
                  setBusy(true); await guard(delAll({ data: { token } })); setBusy(false); void refresh();
                }}><Trash2 />Todo</button>
              )}
            </div>
          )}
          <div className="src-rail-wrap" ref={railWrap}>
          {sources.length > 0 && (
            <div className="src-rail" aria-label="Desliza para seleccionar" data-active={railStart.current !== null}
              onPointerDown={(e) => {
                e.preventDefault();
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                railStart.current = e.clientY + window.scrollY; railBase.current = new Set();
                railY.current = e.clientY;
                railPick(e.clientY);
                cancelAnimationFrame(railRaf.current); railRaf.current = requestAnimationFrame(railLoop);
              }}
              onPointerMove={(e) => { if (railStart.current !== null) { railY.current = e.clientY; railPick(e.clientY); } }}
              onPointerUp={() => {
                if (railStart.current === null) return;
                railStart.current = null; cancelAnimationFrame(railRaf.current);
                const ids = [...selectedRef.current];
                if (ids.length) setAskDelete(ids);
              }}
              onPointerCancel={() => { railStart.current = null; cancelAnimationFrame(railRaf.current); }}
            ><span className="src-rail-grip" /></div>
          )}
          <div className="settings-group"
            onPointerMove={(e) => {
              if (dragMode.current === null) return;
              const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-sel-id]") as HTMLElement | null;
              const id = el?.dataset["selId"];
              if (!id) return;
              setSelected((prev) => {
                const has = prev.has(id);
                if (has === dragMode.current) return prev;
                const n = new Set(prev); if (dragMode.current) n.add(id); else n.delete(id); return n;
              });
            }}
            onPointerUp={() => (dragMode.current = null)}
            onPointerCancel={() => (dragMode.current = null)}
            onPointerLeave={() => (dragMode.current = null)}
          >
            {sources.length === 0 && <p className="catalog-note">Aún no hay fuentes.</p>}
            {sources.map((s) => {
              const prog = s.progress as { stage?: string; done?: number; total?: number };
              const on = selected.has(s.id);
              return (
                <div key={s.id} className="admin-source src-row" data-on={on} data-sel-id={s.id}>
                  <button
                    className="src-check src-check-lg"
                    data-on={on}
                    aria-label={on ? "Quitar selección" : "Seleccionar"}
                    aria-pressed={on}
                    style={{ touchAction: "none" }}
                    onPointerDown={(e) => {
                      (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
                      dragMode.current = !on;
                      setSelected((prev) => { const n = new Set(prev); if (on) n.delete(s.id); else n.add(s.id); return n; });
                    }}
                  >{on && <IcCheck />}</button>
                  <div className="settings-row-copy">
                    <strong>{s.name}</strong>
                    <span>{s.url}</span>
                    <span>
                      {s.status === "syncing"
                        ? `Sincronizando… ${prog.stage ?? ""} ${prog.total ? `${prog.done ?? 0}/${prog.total}` : ""}`
                        : `${s.contentCount} elementos · ${s.last_synced_at ? `última sincronización ${new Date(s.last_synced_at).toLocaleString()}` : "nunca sincronizado"}`}
                    </span>
                    {s.last_error && <span className="admin-error">{s.last_error}</span>}
                  </div>
                  <div className="admin-actions">
                    <button aria-label="Sincronizar ahora" disabled={s.status === "syncing"} onClick={() => void runSync(s.id)}>
                      {s.status === "syncing" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                    </button>
                    <button aria-label="Eliminar" onClick={async () => {
                      if (!confirm(`¿Eliminar ${s.name} y todo su contenido?`)) return;
                      await guard(del({ data: { token, id: s.id } })); void refresh();
                    }}><Trash2 /></button>
                  </div>
                </div>
              );
            })}
          </div>
          </div>
          {askDelete && (
            <div className="src-ask" role="dialog" aria-modal="true" onClick={() => !busy && setAskDelete(null)}>
              <div className="src-ask-card" onClick={(e) => e.stopPropagation()}>
                <strong>¿Eliminar {askDelete.length} fuente{askDelete.length > 1 ? "s" : ""}?</strong>
                <span>También se borrará su contenido. No se puede deshacer.</span>
                <div className="src-ask-btns">
                  <button disabled={busy} onClick={() => { setAskDelete(null); setSelected(new Set()); }}>Cancelar</button>
                  <button className="danger" disabled={busy} onClick={async () => {
                    setBusy(true);
                    for (const id of askDelete) { try { await del({ data: { token, id } }); } catch { /* sigue con las demás */ } }
                    setAskDelete(null); setSelected(new Set()); setBusy(false); void refresh();
                  }}>{busy ? <Loader2 className="animate-spin" /> : <Trash2 />}Eliminar</button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === "video" && <VideoLink token={token} onAuthError={onLogout} />}

      {tab === "movies" && <Movies token={token} onAuthError={onLogout} />}

      {tab === "library" && <Library token={token} onAuthError={onLogout} />}

    </>
  );
}

type Movie = Awaited<ReturnType<typeof listMovies>>[number];

function Movies({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const list = useServerFn(listMovies);
  const add = useServerFn(addEpisodeUrl);
  const [items, setItems] = useState<Movie[] | null>(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Movie | null>(null);
  const [url, setUrl] = useState("");
  const [season, setSeason] = useState("");
  const [count, setCount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try { setItems(await list({ data: { token } })); }
    catch (e) { if (/Unauthorized|expired/i.test((e as Error).message)) onAuthError(); setItems([]); }
  }, [list, token, onAuthError]);
  useEffect(() => { void load(); }, [load]);

  if (sel) {
    const submit = async (e: FormEvent) => {
      e.preventDefault();
      setBusy(true); setMsg(null);
      try {
        const n = parseInt(season, 10);
        const r = await add({ data: { token, contentId: sel.id, url: url.trim(), season: Number.isFinite(n) && n > 0 ? n : null, count: parseInt(count, 10) > 0 ? parseInt(count, 10) : null } });
        if (r.ok) {
          setUrl("");
          setMsg({ ok: true, text: `Temporada ${r.seasons.join(", ")} · ${r.added} capítulo${r.added === 1 ? "" : "s"} nuevo${r.added === 1 ? "" : "s"}${r.updated ? `, ${r.updated} ya existían` : ""}${r.failed?.length ? ` · sin video para ${r.failed.join(", ")}` : ""}.` });
          void load();
        } else setMsg({ ok: false, text: r.error });
      } catch (e) { setMsg({ ok: false, text: (e as Error).message || "El escaneo falló" }); }
      setBusy(false);
    };
    return (
      <section className="settings-section movie-editor">
        <button className="admin-link movie-back" onClick={() => { setSel(null); setMsg(null); setUrl(""); setSeason(""); setCount(""); }}><ChevronLeft size={18} /> Series</button>
        <h2 className="movie-title">{sel.title}</h2>
        <form className="admin-form" onSubmit={submit}>
          <label className="movie-label">Agregar URL</label>
          <input className="admin-input" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://…/episodio/serie-2-episodio-1/" value={url} onChange={(e) => setUrl(e.target.value)} />
          <label className="movie-label">Temporada <span>(opcional · se detecta sola)</span></label>
          <input className="admin-input" inputMode="numeric" pattern="[0-9]*" placeholder="Auto" value={season} onChange={(e) => setSeason(e.target.value.replace(/\D/g, "").slice(0, 2))} />
          <label className="movie-label">Cantidad de capítulos <span>(opcional · escanea del 1 al N según la URL)</span></label>
          <input className="admin-input" inputMode="numeric" pattern="[0-9]*" placeholder="ej. 24" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 3))} />
          <button className="admin-button" disabled={!url.trim() || busy}>{busy ? (count ? `Escaneando ${count} capítulos…` : "Escaneando…") : "Agregar temporada / capítulos"}</button>
        </form>
        {msg && <p className={msg.ok ? "admin-ok" : "admin-error"}>{msg.text}</p>}
        <p className="admin-hint">Pega el enlace de un episodio o temporada. La temporada y los capítulos se detectan solos y nunca se duplican.</p>
      </section>
    );
  }

  const shown = (items ?? []).filter((m) => m.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className="settings-section">
      <h2>Series</h2>
      <input className="admin-input" placeholder="Buscar series" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="settings-group movie-list">
        {items === null && <p className="catalog-note"><Loader2 className="animate-spin" /></p>}
        {items && shown.length === 0 && <p className="catalog-note">Aún no hay series.</p>}
        {shown.map((m) => (
          <button key={m.id} className="movie-row" onClick={() => setSel(m)}>
            {m.cover_url ? <img src={m.cover_url} alt="" loading="lazy" /> : <span className="movie-thumb" />}
            <span className="settings-row-copy"><strong>{m.title}</strong><span>{m.seasons} temporada{m.seasons === 1 ? "" : "s"} · {m.episodes} capítulos</span></span>
            <ChevronRight size={18} />
          </button>
        ))}
      </div>
    </section>
  );
}

const HIST_KEY = "admin-scan-history";
const LAST_KEY = "admin-last-clip";
type HistItem = { at: number; ok: boolean; text: string };
const readHistory = (): HistItem[] => { try { return JSON.parse(localStorage.getItem(HIST_KEY) ?? "[]"); } catch { return []; } };
const pushHistory = (h: Omit<HistItem, "at">) => {
  try { localStorage.setItem(HIST_KEY, JSON.stringify([{ ...h, at: Date.now() }, ...readHistory()].slice(0, 30))); } catch { /* ignore */ }
};

// Module-level scan job: keeps running while the admin switches tabs or leaves the panel.
type Job = { url: string; busy: boolean; msg: { ok: boolean; text: string } | null };
let job: Job = { url: "", busy: false, msg: null };
const subs = new Set<() => void>();
const setJob = (p: Partial<Job>) => { job = { ...job, ...p }; subs.forEach((f) => f()); };
type AddFn = (a: { data: { token: string; url: string } }) => ReturnType<typeof addSeriesFromEpisode>;
async function runJob(add: AddFn, token: string, link: string, onAuthError: () => void) {
  if (job.busy) return;
  setJob({ url: link, busy: true, msg: { ok: true, text: "Escaneando capítulos… puedes salir, sigue en segundo plano." } });
  let total = 0;
  try {
    for (let round = 0; round < 10; round++) {
      const r = await add({ data: { token, url: link } });
      if (!r.ok) { setJob({ msg: { ok: false, text: r.error } }); pushHistory({ ok: false, text: r.error }); break; }
      total += r.added;
      const text = `${r.title} · ${total} capítulo${total === 1 ? "" : "s"} nuevo${total === 1 ? "" : "s"}${r.seasons.length ? ` · temporada ${r.seasons.join(", ")}` : ""}`;
      if (!r.more) { setJob({ url: "", msg: { ok: true, text: `${text}. Listo, ya está en la app.` } }); pushHistory({ ok: true, text }); break; }
      setJob({ msg: { ok: true, text: `${text} · continuando…` } });
    }
  } catch (err) {
    const m = (err as Error).message;
    if (/Unauthorized|expired/i.test(m)) onAuthError();
    setJob({ msg: { ok: false, text: m || "El escaneo falló" } });
    pushHistory({ ok: false, text: m || "El escaneo falló" });
  }
  setJob({ busy: false });
}
const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

function VideoLink({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const add = useServerFn(addSeriesFromEpisode);
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  const [url, setUrl] = useState(job.url);
  const start = useCallback((link: string) => {
    const l = link.trim();
    if (!isUrl(l) || job.busy) return;
    setUrl(l);
    try { localStorage.setItem(LAST_KEY, l); } catch { /* ignore */ }
    void runJob(add, token, l, onAuthError);
  }, [add, token, onAuthError]);

  // Auto-detect a new link in the clipboard when the panel opens or regains focus.
  useEffect(() => {
    const check = async () => {
      try {
        const t = (await navigator.clipboard.readText()).trim();
        if (isUrl(t) && t !== localStorage.getItem(LAST_KEY)) start(t);
      } catch { /* browser needs a tap: use the Pegar button */ }
    };
    void check();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [start]);

  const pasteBtn = async () => {
    try { const t = (await navigator.clipboard.readText()).trim(); if (isUrl(t)) start(t); else setJob({ msg: { ok: false, text: "El portapapeles no tiene un enlace" } }); }
    catch { setJob({ msg: { ok: false, text: "Permite el acceso al portapapeles o pega en el campo" } }); }
  };
  const busy = job.busy;
  return (
    <section className="settings-section">
      <h2>Agregar desde enlace de video</h2>
      <form className="admin-form" onSubmit={(e) => { e.preventDefault(); start(url); }}>
        <input className="admin-input" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://…/episodio/serie-episodio-1/" value={url}
          onChange={(e) => setUrl(e.target.value)}
          onPaste={(e) => { const t = e.clipboardData.getData("text").trim(); if (isUrl(t)) { e.preventDefault(); start(t); } }} />
        <button type="button" className="admin-button" disabled={busy} onClick={pasteBtn}>{busy ? "Escaneando…" : "Pegar y escanear"}</button>
      </form>
      {job.msg && <p className={job.msg.ok ? "admin-ok" : "admin-error"}>{job.msg.text}</p>}
      <p className="admin-hint">Copia el enlace de un episodio y vuelve aquí: se detecta y escanea solo. El escaneo sigue aunque cambies de pestaña o salgas del panel. Nunca se duplican capítulos.</p>
    </section>
  );
}

function Library({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const list = useServerFn(listMovies);
  const remove = useServerFn(deleteContent);
  const [items, setItems] = useState<Movie[] | null>(null);
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    try { setItems(await list({ data: { token } })); }
    catch (e) { if (/Unauthorized|expired/i.test((e as Error).message)) onAuthError(); setItems([]); }
  }, [list, token, onAuthError]);
  useEffect(() => { void load(); }, [load]);
  const shown = (items ?? []).filter((m) => m.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className="settings-section">
      <h2>Biblioteca · {items?.length ?? 0} videos</h2>
      <input className="admin-input" placeholder="Buscar videos" value={q} onChange={(e) => setQ(e.target.value)} />
      {err && <p className="admin-error">{err}</p>}
      <div className="settings-group movie-list">
        {items === null && <p className="catalog-note"><Loader2 className="animate-spin" /></p>}
        {items && shown.length === 0 && <p className="catalog-note">Aún no hay videos.</p>}
        {shown.map((m) => (
          <div key={m.id}>
          <div className="movie-row">
            {m.cover_url ? <img src={m.cover_url} alt="" loading="lazy" /> : <span className="movie-thumb" />}
            <span className="settings-row-copy" role="button" style={{ cursor: "pointer" }} onClick={() => setOpenId(openId === m.id ? null : m.id)}><strong>{m.title}</strong><span>{m.seasons} temporada{m.seasons === 1 ? "" : "s"} · {m.episodes} capítulos</span></span>
            <div className="admin-actions">
              <button aria-label={`Eliminar ${m.title}`} disabled={busyId === m.id} onClick={async () => {
                if (!confirm(`¿Eliminar "${m.title}" y todos sus capítulos?`)) return;
                setBusyId(m.id); setErr("");
                try { await remove({ data: { token, id: m.id } }); setItems((p) => (p ?? []).filter((x) => x.id !== m.id)); }
                catch (e) { const msg = (e as Error).message; if (/Unauthorized|expired/i.test(msg)) onAuthError(); setErr(msg || "No se pudo eliminar"); }
                setBusyId(null);
              }}>{busyId === m.id ? <Loader2 className="animate-spin" /> : <Trash2 />}</button>
            </div>
          </div>
          {openId === m.id && <LibEpisodes token={token} contentId={m.id} onAuthError={onAuthError} onCount={(n) => setItems((p) => (p ?? []).map((x) => x.id === m.id ? { ...x, episodes: n } : x))} />}
          </div>
        ))}
      </div>
    </section>
  );
}

type LibEp = Awaited<ReturnType<typeof listContentEpisodes>>[number];
function LibEpisodes({ token, contentId, onAuthError, onCount }: { token: string; contentId: string; onAuthError: () => void; onCount: (n: number) => void }) {
  const list = useServerFn(listContentEpisodes);
  const del = useServerFn(deleteEpisode);
  const [eps, setEps] = useState<LibEp[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    list({ data: { token, id: contentId } })
      .then((r) => setEps([...r].sort((a, b) => (a.season ?? 1) - (b.season ?? 1) || (a.number ?? 0) - (b.number ?? 0) || a.sort_order - b.sort_order)))
      .catch((e) => { if (/Unauthorized|expired/i.test((e as Error).message)) onAuthError(); setEps([]); });
  }, [list, token, contentId, onAuthError]);
  const t = q.trim().toLowerCase();
  const shown = (eps ?? []).filter((e) => !t || String(e.number ?? "") === t.replace(/\D/g, "") || `t${e.season ?? 1} cap ${e.number ?? ""} ${e.title ?? ""}`.toLowerCase().includes(t));
  return (
    <div style={{ padding: "6px 4px 12px 12px", display: "grid", gap: 6 }}>
      <input className="admin-input" style={{ fontSize: 16, padding: "6px 10px" }} placeholder="Buscar capítulo (ej. 12)" value={q} onChange={(e) => setQ(e.target.value)} />
      {eps === null && <Loader2 className="animate-spin" />}
      {eps && shown.length === 0 && <p className="catalog-note">Sin capítulos.</p>}
      <div style={{ maxHeight: 320, overflowY: "auto", display: "grid", gap: 4 }}>
        {shown.map((e) => (
          <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between" }}>
            <span style={{ fontSize: 14 }}>T{e.season ?? 1} · Capítulo {e.number ?? "?"}</span>
            <button className="admin-actions" aria-label={`Eliminar capítulo ${e.number ?? ""}`} disabled={busy === e.id} onClick={async () => {
              if (!confirm(`¿Eliminar T${e.season ?? 1} · Capítulo ${e.number ?? "?"}?`)) return;
              setBusy(e.id);
              try { await del({ data: { token, id: e.id } }); setEps((p) => { const n = (p ?? []).filter((x) => x.id !== e.id); onCount(n.length); return n; }); }
              catch (err) { if (/Unauthorized|expired/i.test((err as Error).message)) onAuthError(); }
              setBusy(null);
            }}>{busy === e.id ? <Loader2 className="animate-spin" /> : <Trash2 size={16} />}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminMenu({ token, onLogout }: { token: string; onLogout: () => void }) {
  const getEmail = useServerFn(getAdminEmail);
  const update = useServerFn(updateCredentials);
  const list = useServerFn(listSources);
  const sync = useServerFn(syncSource);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<null | "email" | "password" | "history">(null);
  const [email, setEmail] = useState("");
  const [value, setValue] = useState("");
  const [current, setCurrent] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [history, setHistory] = useState<HistItem[]>([]);
  useEffect(() => { if (open) { getEmail({ data: { token } }).then((r) => setEmail(r.email)).catch(() => {}); setHistory(readHistory()); } }, [open, getEmail, token]);
  const syncAll = async () => {
    setMsg(null);
    try {
      const all = (await list({ data: { token } })).filter((s) => s.enabled);
      for (let i = 0; i < all.length; i++) {
        setSyncing(`${i + 1}/${all.length}`);
        await sync({ data: { token, id: all[i]!.id } }).catch(() => null);
      }
      setMsg({ ok: true, t: `Listo: ${all.length} fuente${all.length === 1 ? "" : "s"} sincronizada${all.length === 1 ? "" : "s"}` });
    } catch (e) {
      if (/Unauthorized|expired/i.test((e as Error).message)) onLogout();
      setMsg({ ok: false, t: "No se pudo sincronizar" });
    }
    setSyncing(null);
  };
  const close = () => { setOpen(false); setMode(null); setValue(""); setCurrent(""); setMsg(null); };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const r = await update({ data: { token, currentPassword: current, ...(mode === "email" ? { email: value } : { password: value }) } });
      if (r.ok) { setMsg({ ok: true, t: mode === "email" ? "Correo actualizado" : "Contraseña actualizada" }); if (mode === "email") setEmail(value.trim().toLowerCase()); setValue(""); setCurrent(""); }
      else setMsg({ ok: false, t: r.error });
    } catch { setMsg({ ok: false, t: mode === "password" ? "Mínimo 8 caracteres" : "Correo no válido" }); }
    setBusy(false);
  };
  return (
    <>
      <button className="admin-burger" aria-label="Menú" onClick={() => setOpen(true)}><IcMenu /></button>
      {typeof document !== "undefined" && createPortal(<>
      <div className="admin-drawer-scrim" data-open={open} onClick={close} />
      <aside className="admin-drawer" data-open={open} aria-hidden={!open}>
        <div className="admin-drawer-head">
          <div><strong>Administrador</strong><span>{email || "…"}</span></div>
          <button aria-label="Cerrar" onClick={close}><X /></button>
        </div>
        <nav className="admin-drawer-list">
          <button onClick={syncAll} disabled={syncing !== null}>{syncing !== null ? <Loader2 className="animate-spin" /> : <RefreshCw />}{syncing !== null ? `Sincronizando ${syncing}…` : "Sincronizar todo ahora"}</button>
          <button data-active={mode === "history"} onClick={() => { setMode(mode === "history" ? null : "history"); setMsg(null); }}><History />Historial de escaneos</button>
          <button onClick={() => window.open("/", "_blank")}><ExternalLink />Abrir la app</button>
          <button onClick={() => location.reload()}><RotateCw />Recargar panel</button>
          <button data-active={mode === "email"} onClick={() => { setMode(mode === "email" ? null : "email"); setMsg(null); setValue(""); }}><Mail />Cambiar correo</button>
          <button data-active={mode === "password"} onClick={() => { setMode(mode === "password" ? null : "password"); setMsg(null); setValue(""); }}><KeyRound />Cambiar contraseña</button>
        </nav>
        {msg && !mode && <p className={msg.ok ? "admin-ok" : "admin-error"}>{msg.t}</p>}
        {mode === "history" && (
          <div className="admin-drawer-form">
            {history.length === 0 ? <p className="admin-hint">Aún no hay escaneos.</p> : history.map((h, i) => (
              <p key={i} className={h.ok ? "admin-ok" : "admin-error"}>{new Date(h.at).toLocaleString("es")} · {h.text}</p>
            ))}
            {history.length > 0 && <button className="admin-button" onClick={() => { localStorage.removeItem(HIST_KEY); setHistory([]); }}>Borrar historial</button>}
          </div>
        )}
        {(mode === "email" || mode === "password") && (
          <form className="admin-form admin-drawer-form" onSubmit={submit}>
            <input className="admin-input" type={mode === "email" ? "email" : "password"} autoCapitalize="none" autoComplete={mode === "email" ? "email" : "new-password"} placeholder={mode === "email" ? "Nuevo correo" : "Nueva contraseña (mín. 8)"} value={value} onChange={(e) => setValue(e.target.value)} />
            <input className="admin-input" type="password" autoComplete="current-password" placeholder="Contraseña actual" value={current} onChange={(e) => setCurrent(e.target.value)} />
            {msg && <p className={msg.ok ? "admin-ok" : "admin-error"}>{msg.t}</p>}
            <button className="admin-button" disabled={busy || !value || !current}>{busy ? "Guardando…" : "Guardar"}</button>
          </form>
        )}
        <button className="admin-drawer-logout" onClick={() => { close(); onLogout(); }}><LogOut />Cerrar sesión</button>
      </aside>
      </>, document.body)}
    </>
  );
}
