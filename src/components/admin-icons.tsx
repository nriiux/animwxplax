import type { SVGProps } from "react";

// Thick rounded single-line icons (reference style): 2.2 stroke, soft terminals.
const b = (p: SVGProps<SVGSVGElement>) => ({
  viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2,
  strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, ...p,
});

/** API: curly braces with a dot */
export const IcAdd = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><path d="M8 4.5c-2 0-2.6 1-2.6 2.6v2.2c0 1.2-.8 2.2-2 2.7 1.2.5 2 1.5 2 2.7v2.2c0 1.6.6 2.6 2.6 2.6" /><path d="M16 4.5c2 0 2.6 1 2.6 2.6v2.2c0 1.2.8 2.2 2 2.7-1.2.5-2 1.5-2 2.7v2.2c0 1.6-.6 2.6-2.6 2.6" /><path d="M12 12h.01" strokeWidth={3} /></svg>
);
/** Video: rounded play window */
export const IcVideo = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><rect x="3" y="4.5" width="18" height="15" rx="5" /><path d="M10.2 9.4v5.2l4.3-2.6-4.3-2.6Z" /></svg>
);
/** Sync: open loop with arrow (like "Share") */
export const IcRepo = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><path d="M19.5 12a7.5 7.5 0 1 1-3-6" /><path d="M16.5 2.8V6h-3.2" /><path d="M12 8.5V12l2.3 1.6" /></svg>
);
/** Sources: terminal prompt */
export const IcSource = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><rect x="3" y="4.5" width="18" height="15" rx="5" /><path d="m7.5 10 2.5 2-2.5 2" /><path d="M12.5 15h4" /></svg>
);
/** Series: stacked cards */
export const IcSeries = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><rect x="3" y="7.5" width="18" height="12.5" rx="4.5" /><path d="M6.5 4h11" /></svg>
);
/** Library: code brackets on a page */
export const IcLibrary = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><path d="M6 3.5h8.5L19 8v9.5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-11a3 3 0 0 1 1-3Z" /><path d="m10 11.5-2 2 2 2M14 11.5l2 2-2 2" /></svg>
);
export const IcMenu = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><path d="M4.5 7h15M4.5 12h9M4.5 17h15" /></svg>
);
export const IcCheck = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)} strokeWidth={2.6}><path d="m6.5 12.4 3.6 3.5 7.4-7.8" /></svg>
);
export const IcSearch = (p: SVGProps<SVGSVGElement>) => (
  <svg {...b(p)}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
);

type Tok = [cls: string, text: string];
const SNIPPETS: Record<string, { file: string; lines: Tok[][] }> = {
  video: { file: "scan.ts", lines: [
    [["k", "import"], ["", " { scan } "], ["k", "from"], ["s", " \"@/core\""]],
    [["k", "const"], ["", " ep = "], ["k", "await"], ["f", " scan"], ["", "(url, { seasons: "], ["n", "true"], ["", " })"]],
    [["", "ep."], ["f", "save"], ["", "()  "], ["c", "// ✓ sin duplicados"]],
  ] },
  library: { file: "library.tsx", lines: [
    [["k", "export function"], ["f", " Library"], ["", "() {"]],
    [["", "  "], ["k", "return"], ["", " catalog."], ["f", "map"], ["", "(render)"]],
    [["", "}  "], ["c", "// items: live"]],
  ] },
  movies: { file: "series.ts", lines: [
    [["k", "for"], ["", " ("], ["k", "const"], ["", " s "], ["k", "of"], ["", " seasons) {"]],
    [["", "  s.episodes."], ["f", "sort"], ["", "(byNumber)"]],
    [["", "}  "], ["c", "// T1 → T2 → T3"]],
  ] },
  sources: { file: "sources.sh", lines: [
    [["c", "# auto-sync"]],
    [["k", "$"], ["f", " sync"], ["", " --every "], ["n", "5h"], ["", " --merge"]],
    [["s", "  ✓ ready"], ["c", "  0 errors"]],
  ] },
  repos: { file: "cron.ts", lines: [
    [["k", "const"], ["", " day = "], ["f", "today"], ["", "()"]],
    [["k", "if"], ["", " (series.days."], ["f", "includes"], ["", "(day))"]],
    [["", "  "], ["k", "await"], ["f", " refresh"], ["", "(series)"]],
  ] },
  add: { file: "api.ts", lines: [
    [["k", "const"], ["", " res = "], ["k", "await"], ["f", " fetch"], ["s", "(`/api/anime`)"]],
    [["k", "const"], ["", " { results } = "], ["k", "await"], ["", " res."], ["f", "json"], ["", "()"]],
    [["", "results."], ["f", "group"], ["", "(bySeries)"]],
  ] },
};

/** Decorative code-editor illustration shown at the top of each admin tab. */
export function DevBanner({ tab, title }: { tab: string; title: string }) {
  const s = SNIPPETS[tab] ?? SNIPPETS["video"]!;
  const lines: Tok[][] = [[["c", `// ${title}`]], ...s.lines];
  return (
    <div className="dev-banner" aria-hidden>
      <div className="dev-bar"><i /><i /><i /><span className="dev-tab">{s.file}</span><span className="dev-branch">⎇ main</span></div>
      <div className="dev-body">
        <pre>
          {lines.map((l, i) => (
            <div key={i} className="dev-line"><span className="dev-ln">{i + 1}</span>{l.map(([c, t], j) => <span key={j} className={c ? `dev-${c}` : undefined}>{t}</span>)}{i === lines.length - 1 && <span className="dev-cur" />}</div>
          ))}
        </pre>
        <div className="dev-map">{lines.map((l, i) => <i key={i} style={{ width: `${30 + ((l.length * 17 + i * 11) % 60)}%` }} />)}</div>
      </div>
      <div className="dev-status"><span>● TypeScript</span><span>UTF-8</span><span>Ln {lines.length}, Col 1</span></div>
      <svg className="dev-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5.5l-3 13" /></svg>
    </div>
  );
}
