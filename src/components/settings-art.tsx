// Code-editor illustrations with annotations, used as decoration in Settings.
type Tok = [cls: string, text: string];
type Line = { t: Tok[]; note?: string; indent?: number };

const ART: Record<string, { file: string; lines: Line[] }> = {
  developer: { file: "developer.ts", lines: [
    { t: [["c", "// Hecho por Sam Takumi"]], note: "Comentario" },
    { t: [["k", "class "], ["y", "Developer"], ["", " {"]], note: "Clase" },
    { t: [["k", "public "], ["v", "$stack"], ["", " = "], ["s", "\"Kali Linux\""], ["", ";"]], indent: 1, note: "Variable" },
    { t: [["k", "function "], ["f", "build"], ["", "() {"]], indent: 1, note: "Función" },
    { t: [["k", "return "], ["v", "$this"], ["", "->"], ["f", "ship"], ["", "("], ["s", "\"AniVell\""], ["", ");"]], indent: 2 },
    { t: [["", "}"]], indent: 1 },
    { t: [["", "}"]] },
  ] },
  appearance: { file: "theme.css", lines: [
    { t: [["c", "/* Tu estilo */"]], note: "Comentario" },
    { t: [["y", ":root"], ["", " {"]], note: "Selector" },
    { t: [["v", "--accent"], ["", ": "], ["s", "var(--primary)"], ["", ";"]], indent: 1, note: "Color" },
    { t: [["v", "--radius"], ["", ": "], ["n", "18px"], ["", ";"]], indent: 1, note: "Bordes" },
    { t: [["v", "--motion"], ["", ": "], ["s", "smooth"], ["", ";"]], indent: 1 },
    { t: [["", "}"]] },
  ] },
  viewing: { file: "player.ts", lines: [
    { t: [["k", "const "], ["v", "player"], ["", " = "], ["k", "new "], ["y", "Player"], ["", "();"]], note: "Objeto" },
    { t: [["v", "player"], ["", "."], ["f", "autoplay"], ["", "("], ["n", "true"], ["", ");"]], note: "Autoplay" },
    { t: [["v", "player"], ["", "."], ["f", "onEnd"], ["", "(() => {"]], note: "Evento" },
    { t: [["f", "next"], ["", "("], ["s", "\"episode\""], ["", ");"]], indent: 1 },
    { t: [["", "});"]] },
  ] },
  notifications: { file: "push.ts", lines: [
    { t: [["c", "// Avisos de capítulos"]], note: "Comentario" },
    { t: [["k", "if "], ["", "("], ["v", "episode"], ["", "."], ["f", "isNew"], ["", "()) {"]], note: "Condición" },
    { t: [["f", "notify"], ["", "({ "], ["v", "title"], ["", ", "], ["v", "cover"], ["", " });"]], indent: 1, note: "Enviar" },
    { t: [["", "}"]] },
  ] },
};

export function SetArt({ k }: { k: string }) {
  const a = ART[k];
  if (!a) return null;
  return (
    <div className="code-art" aria-hidden>
      <div className="code-art-bar"><i data-c="g" /><i data-c="y" /><i data-c="r" /><span>{a.file}</span></div>
      <div className="code-art-body">
        {a.lines.map((l, i) => (
          <div key={i} className="code-art-line">
            <span className="code-art-code" style={{ paddingLeft: `${(l.indent ?? 0) * 0.9}rem` }}>
              {l.t.map(([c, t], j) => <span key={j} className={c ? `ca-${c}` : undefined}>{t}</span>)}
            </span>
            {l.note && <span className="code-art-note"><b />{l.note}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
