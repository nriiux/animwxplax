import { Link } from "@tanstack/react-router";
import { useEffect, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { SoftAiring, SoftCollection, SoftHome, SoftSearch, SoftSettings } from "@/components/soft-icons";
import { useAutoTranslate } from "@/lib/auto-translate";
import { usePrefs } from "@/lib/prefs";
import { useT, type TKey } from "@/lib/i18n";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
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
  const [menuOpen, setMenuOpen] = useState(false);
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
    const a = ACCENTS.find((x) => x.id === accent) ?? ACCENTS.find((x) => x.id === "red");
    if (!a) return;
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
        <aside className="app-side-nav" aria-label="Navegación lateral">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild><Button variant="ghost" size="icon" aria-label="Abrir menú" title="Menú" className="app-menu-button"><Menu aria-hidden="true" /></Button></SheetTrigger>
            <SheetContent side="left" className="app-nav-drawer">
              <SheetHeader><SheetTitle>AniVell</SheetTitle></SheetHeader>
              <nav aria-label="Menú principal">{navItems.map(({ label, to, icon: Icon, exact }) => <Link key={to} to={to} {...(exact ? { activeOptions: { exact: true } } : {})} className="app-drawer-link" activeProps={{ className: "app-drawer-link is-active" }} onClick={() => setMenuOpen(false)}><Icon aria-hidden="true" strokeWidth={2.25} /><span>{t(label)}</span></Link>)}</nav>
            </SheetContent>
          </Sheet>
          <nav className="app-rail-links" aria-label="Navegación principal">{navItems.map(({ label, to, icon: Icon, exact }) => <Link key={to} to={to} title={t(label)} aria-label={t(label)} {...(exact ? { activeOptions: { exact: true } } : {})} className="app-rail-link" activeProps={{ className: "app-rail-link is-active" }}><Icon aria-hidden="true" strokeWidth={2.25} /></Link>)}</nav>
        </aside>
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
