export const AIRING_TIME_ZONE = "America/Tegucigalpa";
export const SCAN_INTERVAL_MS = 5 * 3600_000;
export const PREMIERE_INTERVAL_MS = 5 * 60_000;

export function zonedDay(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: AIRING_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { weekday, date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

export type ScanPolicy = { enabled: boolean; days: number[]; airingAt: string | null; status: string; lastAttempt: string | null; failures?: number; automatic?: boolean; staggerKey?: string };

export function scanOffset(key: string) {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (hash % 6) * PREMIERE_INTERVAL_MS;
}

export function episodeProgress(episodes: { season: number | null; number: number | null }[], total: number | null) {
  const season = Math.max(1, ...episodes.map((e) => e.season ?? 1));
  const current = new Set(episodes.filter((e) => (e.season ?? 1) === season).map((e) => e.number).filter((n) => n !== null)).size;
  return { season, current, total, pending: total === null ? null : Math.max(0, total - current) };
}

export function scanDays(policy: ScanPolicy): number[] {
  if (policy.airingAt && ["RELEASING", "NOT_YET_RELEASED"].includes(policy.status)) return [zonedDay(new Date(policy.airingAt)).weekday];
  return policy.days;
}

export function scanDue(policy: ScanPolicy, now: Date) {
  if (!policy.enabled) return false;
  const today = zonedDay(now);
  if (!scanDays(policy).includes(today.weekday)) return false;
  const airing = policy.airingAt ? new Date(policy.airingAt) : null;
  if (policy.automatic) {
    if (!airing || !["RELEASING", "NOT_YET_RELEASED"].includes(policy.status)) return false;
    const first = airing.getTime() + scanOffset(policy.staggerKey ?? "");
    if (now.getTime() < first || today.date !== zonedDay(airing).date) return false;
    if (!policy.lastAttempt || Date.parse(policy.lastAttempt) < first) return true;
  }
  // Confirmed release hour only; don't invent a future weekly premiere.
  const premiere = airing && now.getTime() >= airing.getTime() && now.getTime() < airing.getTime() + 3600_000;
  const retry = Math.min(SCAN_INTERVAL_MS, PREMIERE_INTERVAL_MS * 2 ** Math.min(policy.failures ?? 0, 6));
  const interval = premiere ? PREMIERE_INTERVAL_MS : policy.failures ? retry : SCAN_INTERVAL_MS;
  if (!policy.lastAttempt) return true;
  const previous = new Date(policy.lastAttempt);
  // Start a fresh airing day even if the last request was on the previous day.
  return zonedDay(previous).date !== today.date || now.getTime() - previous.getTime() >= interval;
}

export function nextScan(policy: ScanPolicy, now: Date): string | null {
  if (!policy.enabled || !scanDays(policy).length) return null;
  // Minute-aligned scheduler ticks, bounded to the coming week.
  let time = Math.ceil(now.getTime() / PREMIERE_INTERVAL_MS) * PREMIERE_INTERVAL_MS;
  for (let i = 0; i <= 7 * 24 * 12; i++, time += PREMIERE_INTERVAL_MS) {
    const candidate = new Date(time);
    if (scanDue(policy, candidate)) return candidate.toISOString();
  }
  return null;
}

export const episodeIdentity = (season: number | null, number: number | null) => number === null ? null : `s${season ?? 1}e${number}`;

export function sameReleaseTitle(a: string, b: string) {
  const normalize = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\((tv|sub|dub)\)/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return normalize(a) === normalize(b);
}