type Ep = { season?: number | null; number?: number | null; title?: string | null; url?: string | null; stable_key?: string | null; sort_order?: number | null };

const PATTERNS = [
  /(?:cap[ií]tulo|episod(?:e|io)|ep|cap|ch(?:apter)?)[\s._#-]*(\d{1,4}(?:\.\d+)?)/i,
  /[-_/](\d{1,4})(?:[-_/.]|$)(?!.*[-_/]\d{1,4}(?:[-_/.]|$))/,
];

function fromText(s: string | null | undefined): number | null {
  if (!s) return null;
  for (const p of PATTERNS) {
    const m = s.match(p);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > 0 && n < 10000) return n;
    }
  }
  return null;
}

/** Best-effort real chapter number from any available data. */
export function chapterNumber(e: Ep, fallbackIndex = 0): number {
  if (e.number != null && Number.isFinite(e.number) && e.number > 0) return e.number;
  return (
    fromText(e.title) ??
    fromText(e.url ? e.url.replace(/[?#].*$/, "").replace(/\/+$/, "") : null) ??
    fromText(e.stable_key) ??
    (e.sort_order != null ? e.sort_order + 1 : fallbackIndex + 1)
  );
}

export function sortChapters<T extends Ep>(list: T[]): (T & { chapter: number })[] {
  return list
    .map((e, i) => ({ ...e, chapter: chapterNumber(e, i), _i: i }))
    .sort((a, b) => (a.season ?? 1) - (b.season ?? 1) || a.chapter - b.chapter || a._i - b._i)
    .map(({ _i, ...rest }) => rest as unknown as T & { chapter: number });
}
