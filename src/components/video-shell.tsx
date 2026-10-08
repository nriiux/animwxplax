import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { House, LibraryBig, Search, Settings, type LucideIcon } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Toaster, toast } from "sonner";
import { usePrefs } from "@/lib/prefs";
import { translate, useT, type TKey } from "@/lib/i18n";
import { catalogQuery } from "@/lib/catalog-query";
import { ACCENTS } from "@/lib/accents";

type NavItem = {
  label: TKey;
  to: "/" | "/buscar" | "/coleccion" | "/ajustes";
  icon: LucideIcon;
  exact?: boolean;
};

const navItems: NavItem[] = [
  { label: "home", to: "/", icon: House, exact: true },
  { label: "search", to: "/buscar", icon: Search },
  { label: "collection", to: "/coleccion", icon: LibraryBig },
  { label: "settings", to: "/ajustes", icon: Settings },
];

const SNAP_KEY = "catalog-snapshot";

/** Polls the catalog and shows a gentle toast when new anime / chapters / updates appear. */
function ContentNotifier() {
  const { notify, lang } = usePrefs();
  const { data } = useQuery({ ...catalogQuery, refetchInterval: notify ? 60_000 : false });
  useEffect(() => {
    if (!data) return;
    const next: Record<string, [number, string]> = {};
    for (const c of data) next[c.id] = [c.episodeCount, c.title];
    let prev: Record<string, [number, string]> | null = null;
    try {
      prev = JSON.parse(localStorage.getItem(SNAP_KEY) ?? "null");
    } catch {
      prev = null;
    }
    localStorage.setItem(SNAP_KEY, JSON.stringify(next));
    if (!prev || !notify) return;
    const events: { k: TKey; title: string }[] = [];
    for (const c of data) {
      const p = prev[c.id];
      if (!p) events.push({ k: "newAnime", title: c.title });
      else if (c.episodeCount > p[0]) events.push({ k: "newChapter", title: c.title });
      else if (c.title !== p[1]) events.push({ k: "seriesUpdate", title: c.title });
    }
    events.slice(0, 3).forEach((e, i) =>
      setTimeout(() => toast(translate(lang, e.k), { description: e.title, duration: 4500 }), i * 700),
    );
  }, [data, notify, lang]);
  return null;
}

export function VideoShell({ children }: { children: ReactNode }) {
  const { reduceMotion, accent, lang } = usePrefs();
  const t = useT();
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
  }, [reduceMotion]);
  useEffect(() => {
    const a = ACCENTS.find((x) => x.id === accent) ?? ACCENTS[0]!;
    const s = document.documentElement.style;
    s.setProperty("--primary", a.color);
    s.setProperty("--ring", a.color);
    s.setProperty("--nav-active", a.color);
    s.setProperty("--primary-foreground", a.fg);
  }, [accent]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return (
    <div className="app-stage">
      <div className="app-frame">
        <main className="app-content">{children}</main>
        <nav className="bottom-nav" aria-label="Primary navigation">
          <div className="bottom-nav-grid">
            {navItems.map(({ label, to, icon: Icon, exact }) => (
              <Link
                key={to}
                to={to}
                {...(exact ? { activeOptions: { exact: true } } : {})}
                className="nav-item"
                activeProps={{ className: "nav-item nav-item-active" }}
              >
                <Icon aria-hidden="true" strokeWidth={2.25} />
                <span>{t(label)}</span>
              </Link>
            ))}
          </div>
        </nav>
      </div>
      <ContentNotifier />
      <Toaster
        theme="dark"
        position="top-center"
        toastOptions={{ className: "app-toast" }}
        offset={14}
        visibleToasts={3}
      />
    </div>
  );
}

export function ScreenHeader({ title }: { title: TKey }) {
  const t = useT();
  return (
    <header className="screen-header">
      <h1>{t(title)}</h1>
    </header>
  );
}

export function Note({ k }: { k: TKey }) {
  const t = useT();
  return <p className="catalog-note">{t(k)}</p>;
}

export function Heading({ k }: { k: TKey }) {
  const t = useT();
  return <h2 className="catalog-heading">{t(k)}</h2>;
}

export function EmptyMediaStructure() {
  return (
    <div className="media-structure" aria-hidden="true">
      <div className="media-feature-space" />
      <div className="media-section-rule" />
      <div className="media-grid-space">
        <div />
        <div />
        <div />
      </div>
    </div>
  );
}
