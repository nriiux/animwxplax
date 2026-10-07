import { Link } from "@tanstack/react-router";
import {
  House,
  LibraryBig,
  Search,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { usePrefs } from "@/lib/prefs";

type NavItem = {
  label: string;
  to: "/" | "/buscar" | "/coleccion" | "/ajustes";
  icon: LucideIcon;
  exact?: boolean;
};

const navItems: NavItem[] = [
  { label: "Home", to: "/", icon: House, exact: true },
  { label: "Search", to: "/buscar", icon: Search },
  { label: "Collection", to: "/coleccion", icon: LibraryBig },
  { label: "Settings", to: "/ajustes", icon: Settings },
];

export function VideoShell({ children }: { children: ReactNode }) {
  const { reduceMotion } = usePrefs();
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
  }, [reduceMotion]);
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
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}

export function ScreenHeader({ title }: { title: string }) {
  return (
    <header className="screen-header">
      <h1>{title}</h1>
    </header>
  );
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
