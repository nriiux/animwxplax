import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { deleteContent, addSeriesFromEpisode, addEpisodeUrl, listMovies, deleteAllSources, addRepository, deleteRepository, listRepositories, adminLogin, deleteSource, listSources, saveSource, syncSource, toggleSource } from "@/lib/admin.functions";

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
  useEffect(() => setToken(sessionStorage.getItem(KEY)), []);
  const logout = () => {
    sessionStorage.removeItem(KEY);
    setToken(null);
  };
  return (
    <div className="app-stage">
      <div className="app-frame">
      <main className="app-content admin-app">
      <header className="screen-header"><h1>Admin</h1></header>
      {token ? <Panel token={token} onLogout={logout} /> : <Login onToken={(t) => { sessionStorage.setItem(KEY, t); setToken(t); }} />}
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
        } catch { setErr("Could not sign in"); }
        setBusy(false);
      }}
    >
      <input className="admin-input" type="email" autoComplete="username" autoCapitalize="none" placeholder="Admin email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="admin-input" type="password" autoComplete="current-password" placeholder="Admin password" value={pw} onChange={(e) => setPw(e.target.value)} />
      {err && <p className="admin-error">{err}</p>}
      <button className="admin-button" disabled={busy || !pw || !email}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

type Tab = "add" | "video" | "repos" | "sources" | "movies" | "library";

function Panel({ token, onLogout }: { token: string; onLogout: () => void }) {
  const list = useServerFn(listSources);
  const save = useServerFn(saveSource);
  const toggle = useServerFn(toggleSource);
  const del = useServerFn(deleteSource);
  const sync = useServerFn(syncSource);
  const addRepo = useServerFn(addRepository);
  const listRepos = useServerFn(listRepositories);
  const delRepo = useServerFn(deleteRepository);
  const delAll = useServerFn(deleteAllSources);
  const [repos, setRepos] = useState<Awaited<ReturnType<typeof listRepositories>>>([]);
  const [repoUrl, setRepoUrl] = useState("");
  const [repoMsg, setRepoMsg] = useState("");
  const [tab, setTab] = useState<Tab>("add");
  const [sources, setSources] = useState<Source[]>([]);
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const guard = useCallback(async <T,>(p: Promise<T>) => {
    try { return await p; } catch (e) {
      const m = (e as Error).message;
      if (/Unauthorized|expired/i.test(m)) onLogout();
      setErr(m || "Something went wrong");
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
      setOk("Scanning… title, cover, description and episodes are being added automatically.");
      void refresh();
      const s = await runSync(r.id);
      if (s && !s.error) setOk("Done. The content is now in the app.");
      else setOk("");
    }
    setBusy(false);
  };

  const addRepoAndSync = async (e: FormEvent) => {
    e.preventDefault();
    setErr(""); setRepoMsg("Reading repository…"); setBusy(true);
    const r = await guard(addRepo({ data: { token, url: repoUrl.trim() } }));
    if (r && !r.ok) { setErr(r.error); setRepoMsg(""); }
    if (r && r.ok) {
      setRepoUrl("");
      setRepoMsg(`${r.name} · ${r.format}: ${r.extensions} extensions, ${r.found} sources, ${r.compatible} video sources activated${r.skipped ? ` (${r.skipped} manga/novel skipped)` : ""}.`);
      await refresh();
      let i = 0;
      for (const id of r.newSourceIds) {
        i++;
        setRepoMsg((m) => m.split(" · Scanning")[0] + ` · Scanning sources ${i}/${r.newSourceIds.length}…`);
        await runSync(id);
      }
      setRepoMsg((m) => m.split(" · Scanning")[0] + " · Done. New content is in the app; everything re-syncs every 5 hours.");
    }
    setBusy(false);
  };


  return (
    <>
      <div className="admin-tabs" role="tablist">
        {([["add", "Add"], ["video", "Video"], ["repos", "Repos"], ["sources", "Sources"], ["movies", "Movies"], ["library", "Library"]] as const).map(([k, l]) => (
          <button key={k} role="tab" data-active={tab === k} aria-selected={tab === k} onClick={() => { setTab(k); setErr(""); }}>{l}</button>
        ))}
      </div>

      {tab === "add" && (
        <section className="settings-section">
          <h2>Add from link</h2>
          <form className="admin-form" onSubmit={addAndSync}>
            <input className="admin-input" placeholder="Paste the original page link" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button className="admin-button" disabled={!url || busy}>{busy ? "Scanning…" : "Add automatically"}</button>
          </form>
          <p className="admin-hint">Everything else is automatic: name, cover, description and every episode are detected and added. Sources also update by themselves every 5 hours.</p>
          {ok && <p className="admin-ok">{ok}</p>}
          {err && <p className="admin-error">{err}</p>}
        </section>
      )}

      {tab === "repos" && (
        <section className="settings-section">
          <h2>Extension repositories</h2>
          <form className="admin-form" onSubmit={addRepoAndSync}>
            <input className="admin-input" placeholder="Paste a repository link" value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} />
            <button className="admin-button" disabled={!repoUrl || busy}>{busy ? "Working…" : "Add"}</button>
          </form>
          <p className="admin-hint">Reads JSON, index.pb/protobuf and plain lists. Extensions, sources and their sites are detected and activated automatically, then every series and chapter is scanned.</p>
          {repoMsg && <p className="admin-ok">{repoMsg}</p>}
          {err && <p className="admin-error">{err}</p>}
          <div className="settings-group">
            {repos.length === 0 && <p className="catalog-note">No repositories yet.</p>}
            {repos.map((r) => (
              <div key={r.id} className="admin-source">
                <div className="settings-row-copy">
                  <strong>{r.name}</strong>
                  <span>{r.url}</span>
                  <span>{r.format ?? "—"} · {r.extension_count} extensions · {r.source_count} sources · {r.last_synced_at ? new Date(r.last_synced_at).toLocaleString() : "never"}</span>
                  {r.last_error && <span className="admin-error">{r.last_error}</span>}
                </div>
                <div className="admin-actions">
                  <button aria-label="Delete" onClick={async () => { if (!confirm(`Remove ${r.name}? Its sources and content stay.`)) return; await guard(delRepo({ data: { token, id: r.id } })); void refresh(); }}><Trash2 /></button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "sources" && (
        <section className="settings-section">
          <h2>Sources · auto-sync every 5 hours</h2>
          {sources.length > 0 && (
            <button className="admin-button admin-danger" disabled={busy} onClick={async () => {
              if (!confirm(`Delete ALL ${sources.length} sources, their content and repositories? This cannot be undone.`)) return;
              setBusy(true); await guard(delAll({ data: { token } })); setBusy(false); void refresh();
            }}>Delete all</button>
          )}
          {err && <p className="admin-error">{err}</p>}
          <div className="settings-group">
            {sources.length === 0 && <p className="catalog-note">No sources yet.</p>}
            {sources.map((s) => {
              const prog = s.progress as { stage?: string; done?: number; total?: number };
              return (
                <div key={s.id} className="admin-source">
                  <div className="settings-row-copy">
                    <strong>{s.name}</strong>
                    <span>{s.url}</span>
                    <span>
                      {s.status === "syncing"
                        ? `Syncing… ${prog.stage ?? ""} ${prog.total ? `${prog.done ?? 0}/${prog.total}` : ""}`
                        : `${s.contentCount} items · ${s.last_synced_at ? `last sync ${new Date(s.last_synced_at).toLocaleString()}` : "never synced"}`}
                    </span>
                    {s.last_error && <span className="admin-error">{s.last_error}</span>}
                  </div>
                  <div className="admin-actions">
                    <Switch aria-label="Enabled" checked={s.enabled} onCheckedChange={async (v) => { await guard(toggle({ data: { token, id: s.id, enabled: v } })); void refresh(); }} />
                    <button aria-label="Sync now" disabled={s.status === "syncing"} onClick={() => void runSync(s.id)}>
                      {s.status === "syncing" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                    </button>
                    <button aria-label="Delete" onClick={async () => {
                      if (!confirm(`Delete ${s.name} and all its content?`)) return;
                      await guard(del({ data: { token, id: s.id } })); void refresh();
                    }}><Trash2 /></button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === "video" && <VideoLink token={token} onAuthError={onLogout} />}

      {tab === "movies" && <Movies token={token} onAuthError={onLogout} />}

      {tab === "library" && <Library token={token} onAuthError={onLogout} />}

      <button className="admin-button admin-secondary" onClick={onLogout}>Sign out</button>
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
          setMsg({ ok: true, text: `Season ${r.seasons.join(", ")} · ${r.added} new chapter${r.added === 1 ? "" : "s"} added${r.updated ? `, ${r.updated} already existed` : ""}${r.failed?.length ? ` · no video found for ${r.failed.join(", ")}` : ""}.` });
          void load();
        } else setMsg({ ok: false, text: r.error });
      } catch (e) { setMsg({ ok: false, text: (e as Error).message || "Scan failed" }); }
      setBusy(false);
    };
    return (
      <section className="settings-section movie-editor">
        <button className="admin-link movie-back" onClick={() => { setSel(null); setMsg(null); setUrl(""); setSeason(""); setCount(""); }}><ChevronLeft size={18} /> Movies</button>
        <h2 className="movie-title">{sel.title}</h2>
        <form className="admin-form" onSubmit={submit}>
          <label className="movie-label">Add URL</label>
          <input className="admin-input" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://…/episodio/serie-2-episodio-1/" value={url} onChange={(e) => setUrl(e.target.value)} />
          <label className="movie-label">Season <span>(optional · auto-detected)</span></label>
          <input className="admin-input" inputMode="numeric" pattern="[0-9]*" placeholder="Auto" value={season} onChange={(e) => setSeason(e.target.value.replace(/\D/g, "").slice(0, 2))} />
          <label className="movie-label">Number of chapters <span>(optional · scans 1 to N from the URL pattern)</span></label>
          <input className="admin-input" inputMode="numeric" pattern="[0-9]*" placeholder="e.g. 24" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 3))} />
          <button className="admin-button" disabled={!url.trim() || busy}>{busy ? (count ? `Scanning ${count} chapters…` : "Scanning…") : "Add season / chapters"}</button>
        </form>
        {msg && <p className={msg.ok ? "admin-ok" : "admin-error"}>{msg.text}</p>}
        <p className="admin-hint">Paste an episode or season link. The season and chapter numbers are detected automatically and existing chapters are never duplicated.</p>
      </section>
    );
  }

  const shown = (items ?? []).filter((m) => m.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className="settings-section">
      <h2>Movies</h2>
      <input className="admin-input" placeholder="Search series" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="settings-group movie-list">
        {items === null && <p className="catalog-note"><Loader2 className="animate-spin" /></p>}
        {items && shown.length === 0 && <p className="catalog-note">No series yet.</p>}
        {shown.map((m) => (
          <button key={m.id} className="movie-row" onClick={() => setSel(m)}>
            {m.cover_url ? <img src={m.cover_url} alt="" loading="lazy" /> : <span className="movie-thumb" />}
            <span className="settings-row-copy"><strong>{m.title}</strong><span>{m.seasons} season{m.seasons === 1 ? "" : "s"} · {m.episodes} chapters</span></span>
            <ChevronRight size={18} />
          </button>
        ))}
      </div>
    </section>
  );
}

function VideoLink({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const add = useServerFn(addSeriesFromEpisode);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const link = url.trim();
    setBusy(true); setMsg({ ok: true, text: "Scanning chapters…" });
    let total = 0;
    try {
      for (let round = 0; round < 10; round++) {
        const r = await add({ data: { token, url: link } });
        if (!r.ok) { setMsg({ ok: false, text: r.error }); break; }
        total += r.added;
        const text = `${r.title} · ${total} new chapter${total === 1 ? "" : "s"}${r.seasons.length ? ` · season ${r.seasons.join(", ")}` : ""}`;
        if (!r.more) { setMsg({ ok: true, text: `${text}. Done — it's in the app.` }); setUrl(""); break; }
        setMsg({ ok: true, text: `${text} · continuing…` });
      }
    } catch (err) {
      const m = (err as Error).message;
      if (/Unauthorized|expired/i.test(m)) onAuthError();
      setMsg({ ok: false, text: m || "Scan failed" });
    }
    setBusy(false);
  };
  return (
    <section className="settings-section">
      <h2>Add from video link</h2>
      <form className="admin-form" onSubmit={submit}>
        <input className="admin-input" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://…/episodio/serie-episodio-1/" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="admin-button" disabled={!url.trim() || busy}>{busy ? "Scanning…" : "Find chapters"}</button>
      </form>
      {msg && <p className={msg.ok ? "admin-ok" : "admin-error"}>{msg.text}</p>}
      <p className="admin-hint">Paste the link of one episode. Only that series is scanned: the next chapters (2, 3, 4…) and then the following seasons. Existing chapters are never duplicated.</p>
    </section>
  );
}

function Library({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const list = useServerFn(listMovies);
  const remove = useServerFn(deleteContent);
  const [items, setItems] = useState<Movie[] | null>(null);
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    try { setItems(await list({ data: { token } })); }
    catch (e) { if (/Unauthorized|expired/i.test((e as Error).message)) onAuthError(); setItems([]); }
  }, [list, token, onAuthError]);
  useEffect(() => { void load(); }, [load]);
  const shown = (items ?? []).filter((m) => m.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className="settings-section">
      <h2>Library · {items?.length ?? 0} videos</h2>
      <input className="admin-input" placeholder="Search videos" value={q} onChange={(e) => setQ(e.target.value)} />
      {err && <p className="admin-error">{err}</p>}
      <div className="settings-group movie-list">
        {items === null && <p className="catalog-note"><Loader2 className="animate-spin" /></p>}
        {items && shown.length === 0 && <p className="catalog-note">No videos yet.</p>}
        {shown.map((m) => (
          <div key={m.id} className="movie-row">
            {m.cover_url ? <img src={m.cover_url} alt="" loading="lazy" /> : <span className="movie-thumb" />}
            <span className="settings-row-copy"><strong>{m.title}</strong><span>{m.seasons} season{m.seasons === 1 ? "" : "s"} · {m.episodes} chapters</span></span>
            <div className="admin-actions">
              <button aria-label={`Delete ${m.title}`} disabled={busyId === m.id} onClick={async () => {
                if (!confirm(`Delete "${m.title}" and all its chapters?`)) return;
                setBusyId(m.id); setErr("");
                try { await remove({ data: { token, id: m.id } }); setItems((p) => (p ?? []).filter((x) => x.id !== m.id)); }
                catch (e) { const msg = (e as Error).message; if (/Unauthorized|expired/i.test(msg)) onAuthError(); setErr(msg || "Could not delete"); }
                setBusyId(null);
              }}>{busyId === m.id ? <Loader2 className="animate-spin" /> : <Trash2 />}</button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
