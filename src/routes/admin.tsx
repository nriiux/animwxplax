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

