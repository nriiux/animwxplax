import { fuzzy } from "fast-fuzzy";

/** Keep Unicode and meaningful sequel numbers; punctuation is not identity. */
export function normTitle(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/(\d+)(?:st|nd|rd|th)\s+season/g, "season $1")
    .replace(/\btemporada\b/g, "season").replace(/\bs\s*(\d+)\b/g, "season $1")
    .replace(/\b(tv|hd|sub|espanol|latino)\b/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

function marker(title: string, kind: "season" | "part"): number | null {
  const normalized = normTitle(title);
  const number = normalized.match(new RegExp(`\\b${kind} (\\d+)\\b`))?.[1];
  if (number) return Number(number);
  if (kind === "season") {
    const roman = normalized.match(/\b(ii|iii|iv|v)$/)?.[1];
    if (roman) return ({ ii: 2, iii: 3, iv: 4, v: 5 } as Record<string, number>)[roman] ?? null;
    const trailing = normalized.match(/\s(\d+)$/)?.[1];
    if (trailing) return Number(trailing);
  }
  return null;
}

function baseTitle(title: string): string {
  return title.split(/\s*[:|]\s*|\s+[–—-]\s+/)[0]?.trim() ?? title;
}

export function titleVariants(titles: readonly string[]): string[] {
  const originals = titles.map((t) => t.trim()).filter(Boolean);
  const variants: string[] = [...originals];
  for (const title of originals) {
    const base = baseTitle(title);
    const season = marker(title, "season");
    const clean = base.replace(/\b(?:season|temporada)\s*\d+|\d+(?:st|nd|rd|th)\s+season|\bs\d+\b/gi, "").trim();
    if (season) variants.push(`${clean} Season ${season}`, `${clean} S${season}`, `${clean} ${season === 2 ? "2nd" : season === 3 ? "3rd" : `${season}th`} Season`);
    // Drop only the trailing arc/subtitle segment, then try a compact spelling (DAN DA DAN -> Dandadan).
    const trimmed = title.match(/^(.*)(?:\s+[–—-]\s+|\s*[:|]\s*)[^–—:|]+$/)?.[1]?.trim() ?? "";
    const compact = normTitle(base).replace(/ /g, "");
    variants.push(base, clean, trimmed, normTitle(title));
    if (compact.length >= 5 && /\b\p{L}{1,3} \p{L}{1,3}\b/u.test(normTitle(base))) variants.push(compact);
  }
  // Interleave original names with their broad query, keeping synonyms reachable.
  const ordered = originals.flatMap((t) => [t, baseTitle(t)]).concat(variants);
  const seen = new Set<string>();
  return ordered.filter((t) => {
    const key = t.toLowerCase().trim();
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0, 14);
}

export function titleScore(candidate: string, aliases: readonly string[]): number {
  const normalized = normTitle(candidate);
  if (!normalized) return 0;
  for (const kind of ["season", "part"] as const) {
    const expected = aliases.map((t) => marker(t, kind)).filter((v): v is number => v !== null);
    const actual = marker(candidate, kind);
    if (actual !== null && (expected.length ? !expected.includes(actual) : actual > 1)) return 0;
    if (actual === null && expected.some((v) => v > 1) && !aliases.some((a) => normTitle(a) === normalized)) return 0;
  }
  return Math.max(0, ...aliases.map((alias) => {
    const target = normTitle(alias);
    if (normalized === target || normalized.replace(/ /g, "") === target.replace(/ /g, "")) return 1;
    // A sequel listing may append its arc name after the confirmed sequel title.
    if (marker(alias, "season") !== null && (marker(alias, "season") ?? 0) > 1 && normalized.startsWith(`${target} `)) return 0.97;
    // Never fuzzy-match a movie/OVA to the TV series.
    if (/\b(movie|ova|special)\b/.test(normalized) !== /\b(movie|ova|special)\b/.test(target)) return 0;
    const a = normalized.split(" "), b = target.split(" ");
    if (Math.min(a.length, b.length) < 2) return 0;
    const score = fuzzy(normalized, target, { useSellers: false });
    return score >= 0.9 ? score : 0;
  }));
}

export function bestTitleMatch<T>(items: readonly T[], aliases: readonly string[], names: (item: T) => string[]): T | null {
  const ranked = items.map((item) => ({ item, score: Math.max(0, ...names(item).map((name) => titleScore(name, aliases))) }))
    .filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score);
  const first = ranked[0];
  if (!first || (first.score < 1 && ranked[1] && first.score - ranked[1].score < 0.04)) return null;
  return first.item;
}