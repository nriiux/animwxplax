import { Link } from "@tanstack/react-router";
import { useEffect, type ComponentType, type ReactNode, type SVGProps } from "react";
import { SoftAiring, SoftCollection, SoftHome, SoftSearch, SoftSettings } from "@/components/soft-icons";
import { useAutoTranslate } from "@/lib/auto-translate";
import { usePrefs } from "@/lib/prefs";
import { useT, type TKey } from "@/lib/i18n";
import { ACCENTS } from "@/lib/accents";

type NavItem = {
  label: TKey;
  to: "/" | "/emision" | "/buscar" | "/coleccion" | "/ajustes";
  icon: ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number }>;
  exact?: boolean;
};

const navItems: NavItem[] = [
  { label: "home", to: "/", icon: SoftHome, exact: true },
  { label: "airing", to: "/emision", icon: SoftAiring },
  { label: "search", to: "/buscar", icon: SoftSearch },
  { label: "collection", to: "/coleccion", icon: SoftCollection },
  { label: "settings", to: "/ajustes", icon: SoftSettings },
];

export function VideoShell({ children }: { children: ReactNode }) {
  const { reduceMotion, ultraSmooth, accent, lang } = usePrefs();
  const t = useT();
  useAutoTranslate(lang);
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
  }, [reduceMotion]);
  useEffect(() => {
    const h = document.documentElement;
    h.classList.toggle("ultra-smooth", ultraSmooth && !reduceMotion);
    if (!ultraSmooth || reduceMotion) { h.classList.remove("us-lite"); return; }
    let stop = () => {};
    let alive = true;
    import("@/lib/ultra-smooth").then(({ measureHz, startGuard }) => {
      if (!alive) return;
      measureHz(400).then((hz) => alive && h.style.setProperty("--us-hz", String(hz)));
      stop = startGuard((lite) => h.classList.toggle("us-lite", lite));
    });
    return () => { alive = false; stop(); };
  }, [ultraSmooth, reduceMotion]);
  useEffect(() => {
    const a = ACCENTS.find((x) => x.id === accent) ?? ACCENTS.find((x) => x.id === "red")!;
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
