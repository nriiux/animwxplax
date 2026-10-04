import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { VideoShell } from "@/components/video-shell";
import { adminLogin, deleteSource, getSourceDetail, listSources, saveSource, syncSource, toggleSource } from "@/lib/admin.functions";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin — Video" },
      { name: "description", content: "Manage content sources and synchronization." },
      { property: "og:title", content: "Admin — Video" },
      { property: "og:description", content: "Manage content sources and synchronization." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

type Source = Awaited<ReturnType<typeof listSources>>[number];
type Detail = Awaited<ReturnType<typeof getSourceDetail>>;
const KEY = "admin-token";

function AdminPage() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => setToken(sessionStorage.getItem(KEY)), []);
  const logout = () => {
    sessionStorage.removeItem(KEY);
    setToken(null);
  };
  return (
    <VideoShell>
      <Link to="/ajustes" className="back-link">
        <ChevronLeft aria-hidden="true" /> Settings
      </Link>
      <header className="screen-header"><h1>Admin</h1></header>
      {token ? <Panel token={token} onLogout={logout} /> : <Login onToken={(t) => { sessionStorage.setItem(KEY, t); setToken(t); }} />}
    </VideoShell>
  );
}

function Login({ onToken }: { onToken: (t: string) => void }) {
  const login = useServerFn(adminLogin);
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
          const r = await login({ data: { password: pw } });
          if (r.ok) onToken(r.token); else setErr(r.error);
        } catch { setErr("Could not sign in"); }
        setBusy(false);
      }}
    >
      <input className="admin-input" type="password" placeholder="Admin password" value={pw} onChange={(e) => setPw(e.target.value)} />
      {err && <p className="admin-error">{err}</p>}
      <button className="admin-button" disabled={busy || !pw}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

function Panel({ token, onLogout }: { token: string; onLogout: () => void }) {
  const list = useServerFn(listSources);
  const save = useServerFn(saveSource);
  const toggle = useServerFn(toggleSource);
  const del = useServerFn(deleteSource);
  const sync = useServerFn(syncSource);
  const detailFn = useServerFn(getSourceDetail);
  const [sources, setSources] = useState<Source[]>([]);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [syncing, setSyncing] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; detail: Detail } | null>(null);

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
  }, [guard, list, token]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!sources.some((s) => s.status === "syncing")) return;
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [sources, refresh]);

  return (
    <>
      <section className="settings-section">
        <h2>Add source</h2>
        <form
          className="admin-form"
          onSubmit={async (e) => {
            e.preventDefault(); setErr("");
            const r = await guard(save({ data: { token, name, url } }));
            if (r) { setName(""); setUrl(""); void refresh(); }
          }}
        >
          <input className="admin-input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="admin-input" placeholder="https://example.com" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="admin-button" disabled={!name || !url}>Add source</button>
        </form>
        {err && <p className="admin-error">{err}</p>}
      </section>

      <section className="settings-section">
        <h2>Sources · syncs every 5 hours</h2>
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
                  <button aria-label="Sync now" disabled={syncing === s.id || s.status === "syncing"} onClick={async () => {
                    setSyncing(s.id); setErr("");
                    const p = sync({ data: { token, id: s.id } });
                    setTimeout(refresh, 800);
                    const r = await guard(p);
                    if (r?.error) setErr(r.error);
                    if (r && !r.started) setErr("A sync is already running");
                    setSyncing(null); void refresh();
                  }}>
                    {syncing === s.id ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  </button>
                  <button aria-label="Delete" onClick={async () => {
                    if (!confirm(`Delete ${s.name} and all its content?`)) return;
                    await guard(del({ data: { token, id: s.id } })); void refresh();
                  }}><Trash2 /></button>
                  <button className="admin-link" onClick={async () => {
                    if (open?.id === s.id) return setOpen(null);
                    const d = await guard(detailFn({ data: { token, id: s.id } }));
                    if (d) setOpen({ id: s.id, detail: d });
                  }}>{open?.id === s.id ? "Hide" : "View"}</button>
                </div>
                {open?.id === s.id && (
                  <div className="admin-detail">
                    {open.detail.contents.map((c) => (
                      <details key={c.id}>
                        <summary>{c.title} · {c.episodes.length} eps</summary>
                        <ol>{c.episodes.map((e) => <li key={e.id}>{e.title || `Episode ${e.number ?? ""}`}</li>)}</ol>
                      </details>
                    ))}
                    <h3>Recent syncs</h3>
                    {open.detail.logs.map((l) => (
                      <p key={l.id}>{new Date(l.created_at).toLocaleString()} · {l.status}{l.message ? ` · ${l.message}` : ""}</p>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <button className="admin-button admin-secondary" onClick={onLogout}>Sign out</button>
    </>
  );
}
