import { parse, type HTMLElement } from "node-html-parser";
import type {
  DiscoveredContent,
  DiscoveredEpisode,
  DiscoveryResult,
  SyncProgress,
} from "./discovery-types";

const TIMEOUT_MS = 15_000;
const MAX_CONTENT_PAGES = 24;
const MAX_EPISODE_PAGES = 160;
const CONCURRENCY = 6;
const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const UA_DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

export class FetchError extends Error {
  constructor(
    message: string,
    public code: string,
    public status?: number,
  ) {
    super(message);
  }
}

type Page = { url: string; body: string; contentType: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function describeStatus(status: number) {
  if (status === 403) return "Access denied (403)";
  if (status === 404) return "Page not found (404)";
  if (status === 429) return "Too many requests (429)";
  if (status >= 500) return `Server error (${status})`;
  return `Unexpected response (${status})`;
}

async function fetchOnce(url: string, ua = UA): Promise<Page> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const origin = new URL(url).origin;
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "user-agent": ua,
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.9,*/*;q=0.8",
        "accept-language": "es-ES,es;q=0.9,en;q=0.8",
        referer: origin + "/",
        "cache-control": "no-cache",
      },
    });
    const contentType = res.headers.get("content-type") ?? "";
    const body = await res.text();
    const challenged =
      res.headers.has("cf-mitigated") ||
      /cf-chl|challenge-platform|Just a moment\.\.\.|captcha/i.test(body.slice(0, 5000));
    if (challenged) throw new FetchError("The site is protected by a security check.", "blocked", res.status);
    if (!res.ok) throw new FetchError(describeStatus(res.status), "http", res.status);
    return { url: res.url || url, body, contentType };
  } catch (err) {
    if (err instanceof FetchError) throw err;
    const e = err as { name?: string; message?: string; cause?: { code?: string } };
    if (e.name === "AbortError") throw new FetchError("Timed out", "timeout");
    const code = e.cause?.code ?? "";
    if (/ENOTFOUND|EAI_AGAIN|DNS/i.test(code + (e.message ?? ""))) {
      throw new FetchError("Domain could not be resolved (DNS)", "dns");
    }
    throw new FetchError(`Connection error: ${e.message ?? "unknown"}`, "network");
  } finally {
    clearTimeout(timer);
  }
}

/** Fallback reader that fetches the page from a different network and returns raw HTML. */
async function fetchViaReader(url: string): Promise<Page> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(`https://r.jina.ai/${url}`, {
      signal: controller.signal,
      headers: { "x-return-format": "html", "x-no-cache": "true", accept: "text/html" },
    });
    const body = await res.text();
    if (!res.ok || body.length < 200) throw new FetchError(describeStatus(res.status), "http", res.status);
    return { url, body, contentType: "text/html" };
  } catch (err) {
    if (err instanceof FetchError) throw err;
    throw new FetchError("Fallback reader failed", "network");
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPage(url: string): Promise<Page> {
  let first: FetchError;
  try {
    return await fetchOnce(url);
  } catch (err) {
    first = err as FetchError;
  }
  if (first.code === "dns") throw first;
  if (first.code === "http" && first.status === 404) throw first;
  await sleep(first.status === 429 ? 2500 : 600);
  try {
    return await fetchOnce(url, UA_DESKTOP);
  } catch {
    /* try the fallback reader */
  }
  try {
    return await fetchViaReader(url);
  } catch {
    throw first;
  }
}

/* ---------------- helpers ---------------- */

function absolute(href: string | undefined | null, base: string): string | null {
  if (!href) return null;
  const h = href.trim();
  if (!h || h.startsWith("javascript:") || h.startsWith("mailto:") || h.startsWith("data:") || h === "#") return null;
  try {
    const u = new URL(h, base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

export function stableUrlKey(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/+$/, "").toLowerCase() || "/";
    return `${u.hostname.replace(/^www\./, "").toLowerCase()}${path}`;
  } catch {
    return url.toLowerCase();
  }
}

function sameSite(a: string, b: string) {
  try {
    const ha = new URL(a).hostname.replace(/^www\./, "");
    const hb = new URL(b).hostname.replace(/^www\./, "");
    return ha === hb;
  } catch {
    return false;
  }
}

const clean = (s: string | null | undefined, max = 500) => {
  if (!s) return null;
  const t = s.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};

function decodeEntities(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

async function pool<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i] as T, i);
      }
    }),
  );
  return out;
}

/* ---------------- structured data ---------------- */

type Json = Record<string, unknown>;

function flattenLd(node: unknown, out: Json[] = []): Json[] {
  if (Array.isArray(node)) node.forEach((n) => flattenLd(n, out));
  else if (node && typeof node === "object") {
    const o = node as Json;
    out.push(o);
    if (o["@graph"]) flattenLd(o["@graph"], out);
  }
  return out;
}

function ldTypes(o: Json): string[] {
  const t = o["@type"];
  return (Array.isArray(t) ? t : [t]).filter((x): x is string => typeof x === "string");
}

function ldString(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return ldString(v[0]);
  if (v && typeof v === "object") {
    const o = v as Json;
    return ldString(o["url"] ?? o["contentUrl"] ?? o["@id"] ?? o["name"]);
  }
  return null;
}

function readJsonLd(root: HTMLElement): Json[] {
  const out: Json[] = [];
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      flattenLd(JSON.parse(s.textContent.trim()), out);
    } catch {
      /* invalid JSON-LD is ignored */
    }
  }
  return out;
}

function readEmbeddedJson(root: HTMLElement): unknown[] {
  const out: unknown[] = [];
  for (const s of root.querySelectorAll('script#__NEXT_DATA__, script[type="application/json"]')) {
    try {
      out.push(JSON.parse(s.textContent));
    } catch {
      /* ignore */
    }
  }
  return out;
}

type Card = { url: string; title: string | null; image: string | null };

function walkEmbedded(node: unknown, base: string, out: Card[], depth = 0) {
  if (depth > 12 || out.length > 300 || !node) return;
  if (Array.isArray(node)) {
    node.forEach((n) => walkEmbedded(n, base, out, depth + 1));
    return;
  }
  if (typeof node !== "object") return;
  const o = node as Json;
  const title = typeof o["title"] === "string" ? o["title"] : typeof o["name"] === "string" ? o["name"] : null;
  const link = ["url", "href", "link", "permalink", "slug"].map((k) => o[k]).find((v) => typeof v === "string") as
    | string
    | undefined;
  const image = ["image", "poster", "cover", "thumbnail", "thumb", "banner"].map((k) => ldString(o[k])).find(Boolean) ?? null;
  if (title && link && image) {
    const url = absolute(link, base);
    if (url && sameSite(url, base)) out.push({ url, title, image: absolute(image, base) });
  }
  for (const v of Object.values(o)) if (typeof v === "object") walkEmbedded(v, base, out, depth + 1);
}

/* ---------------- page analysis ---------------- */

const EP_TEXT = /(?:episod(?:e|io)s?|cap[ií]tulos?|chapters?|\bcap\b|\bep\b|\bE)[\s._\-#:]*(\d{1,4}(?:\.\d)?)/i;
const EP_HREF = /(?:episod(?:e|io)|capitulo|chapter|\bep|\bcap)[-_/]?(\d{1,4}(?:\.\d)?)(?:\/|$|[-_.?])/i;
const SEASON = /(?:temporada|season|\bS)[\s._\-]*(\d{1,3})/i;
const TRAILING_NUM = /[-_/](\d{1,4})\/?$/;

function meta(root: HTMLElement, ...keys: string[]) {
  for (const k of keys) {
    const el = root.querySelector(`meta[property="${k}"]`) ?? root.querySelector(`meta[name="${k}"]`);
    const v = el?.getAttribute("content");
    if (v && v.trim()) return decodeEntities(v.trim());
  }
  return null;
}

const EMBED_HOSTS =
  /(?:streamtape|streamwish|filemoon|dood|voe\.sx|mp4upload|ok\.ru\/videoembed|mega\.nz\/embed|yourupload|vidhide|streamsb|sbembed|uqload|mixdrop|fembed|vidguard|lulustream|burstcloud|upstream|netu|hqq|youtube\.com\/embed|player\.vimeo|dailymotion\.com\/embed|drive\.google\.com\/file|embed|\/e\/|\/v\/|player)/i;

function tryBase64(s: string): string | null {
  if (!/^[A-Za-z0-9+/=]{16,}$/.test(s)) return null;
  try {
    const d = atob(s);
    return /^https?:\/\//.test(d) ? d : null;
  } catch {
    return null;
  }
}

const DUB_RE = /\b(dub|dubbed|doblaje|doblad[oa]|latino|lat|castellano|cast|espa[ñn]ol|esp|audio[ _-]?latino|spanish)\b/i;
const SUB_RE = /\b(sub|subs|subbed|subtitulad[oa]|vose|japon[ée]s|jap|raw)\b/i;
/** Classifies a hint string as dubbed or subtitled audio. */
/** Servers known to carry Spanish subtitles (e.g. "Yuki") or labelled "Sub Español". */
const ES_SUB_RE = /\b(yuki|vose|sub(?:s|titulad[oa]s?|titulos?)?\s*(?:en\s*)?(?:espa[ñn]ol|esp))\b/i;
export function isSpanishSub(t: string | null | undefined): boolean {
  return !!t && ES_SUB_RE.test(t.replace(/[_-]+/g, " "));
}
export function langFromText(t: string | null | undefined): "dub" | "sub" | null {
  if (!t) return null;
  const s = t.replace(/[_-]+/g, " ");
  if (ES_SUB_RE.test(s)) return "sub";
  if (DUB_RE.test(s)) return "dub";
  if (SUB_RE.test(s)) return "sub";
  return null;
}
function elLang(el: HTMLElement | null): "dub" | "sub" | null {
  let cur: HTMLElement | null = el;
  for (let i = 0; cur && i < 6; i++, cur = cur.parentNode as HTMLElement | null) {
    const attrs = (cur as unknown as { attributes?: Record<string, string> }).attributes ?? {};
    const hint = Object.entries(attrs).filter(([k]) => !/^(src|href|data-src)$/i.test(k)).map(([k, v]) => `${k} ${v}`).join(" ");
    const own = i === 0 ? (cur.textContent ?? "").slice(0, 80) : "";
    const l = langFromText(`${hint} ${own}`);
    if (l) return l;
  }
  return null;
}

function qualityScore(u: string): number {
  let q = 0;
  if (/\.m3u8(\?|$)/i.test(u)) q += 50;
  else if (/\.mp4(\?|$)/i.test(u)) q += 40;
  if (/1080|fullhd|fhd/i.test(u)) q += 20; else if (/720|\bhd\b/i.test(u)) q += 10;
  if (/mega\.nz|streamwish|filemoon|mp4upload|yourupload|vidhide|streamtape|ok\.ru/i.test(u)) q += 15;
  if (/360|480|\bsd\b|low/i.test(u)) q -= 15;
  return q;
}

function extractPlayback(root: HTMLElement, raw: string, base: string, ld: Json[]): string[] {
  const urls = new Map<string, "dub" | "sub" | null>();
  const esSub = new Set<string>();
  let curEl: HTMLElement | null = null;
  const labelOf = (el: HTMLElement | null) => {
    let out = "";
    for (let cur = el, i = 0; cur && i < 4; i++, cur = cur.parentNode as HTMLElement | null) {
      const attrs = (cur as unknown as { attributes?: Record<string, string> }).attributes ?? {};
      out += " " + Object.entries(attrs).filter(([k]) => !/^(src|href)$/i.test(k)).map(([, v]) => v).join(" ");
      if (i === 0) out += " " + (cur.textContent ?? "").slice(0, 60);
    }
    return out;
  };
  const add = (v: string | null | undefined, lang: "dub" | "sub" | null = null) => {
    if (!v) return;
    const b = tryBase64(v.trim());
    const a = absolute(b ?? v, base);
    if (a && lang !== "dub" && (isSpanishSub(a) || (curEl && isSpanishSub(labelOf(curEl))))) esSub.add(a);
    curEl = null;
    if (a && (!urls.has(a) || (!urls.get(a) && lang))) urls.set(a, lang ?? langFromText(a));
  };
  // Tab panels (e.g. "SUB" / "LATINO") — map panel id → language from its tab label.
  const panelLang = new Map<string, "dub" | "sub">();
  root.querySelectorAll("a[href^='#'], [data-target], [data-tab], [aria-controls]").forEach((t) => {
    const id = (t.getAttribute("aria-controls") ?? t.getAttribute("data-target") ?? t.getAttribute("data-tab") ?? t.getAttribute("href") ?? "").replace(/^#/, "");
    const l = langFromText(t.textContent);
    if (id && l) panelLang.set(id, l);
  });
  const ctxLang = (el: HTMLElement) => {
    curEl = el;
    const l = elLang(el);
    if (l) return l;
    for (let cur: HTMLElement | null = el; cur; cur = cur.parentNode as HTMLElement | null) {
      const id = cur.getAttribute?.("id");
      if (id && panelLang.has(id)) return panelLang.get(id)!;
    }
    return null;
  };
  root.querySelectorAll("iframe, embed").forEach((el) => add(el.getAttribute("src") ?? el.getAttribute("data-src"), ctxLang(el)));
  root.querySelectorAll("video, video source, audio source").forEach((el) => add(el.getAttribute("src") ?? el.getAttribute("data-src"), ctxLang(el)));
  root
    .querySelectorAll("[data-video], [data-player], [data-embed], [data-url], [data-link], [data-src]")
    .forEach((el) => {
      for (const k of ["data-video", "data-player", "data-embed", "data-url", "data-link", "data-src"]) {
        const v = el.getAttribute(k);
        if (!v) continue;
        const dec = tryBase64(v) ?? v;
        if (/\.(m3u8|mp4|webm)/i.test(dec) || EMBED_HOSTS.test(dec)) add(dec, ctxLang(el));
      }
    });
  root.querySelectorAll("option[value]").forEach((el) => {
    const v = el.getAttribute("value") ?? "";
    const dec = tryBase64(v) ?? v;
    if (/^https?:\/\//.test(dec) && EMBED_HOSTS.test(dec)) add(dec, ctxLang(el));
  });
  add(meta(root, "og:video", "og:video:url", "og:video:secure_url", "twitter:player"));
  for (const o of ld) {
    add(ldString(o["embedUrl"]));
    add(ldString(o["contentUrl"]));
  }
  const unescaped = raw.replace(/\\\//g, "/");
  const media = unescaped.match(/https?:\/\/[^"'\s<>\\]+?\.(?:m3u8|mp4|webm|mpd)(?:\?[^"'\s<>\\]*)?/gi) ?? [];
  media.slice(0, 15).forEach((u) => add(u));
  // Player URLs stored inside scripts (e.g. var videos = {...})
  for (const s of root.querySelectorAll("script")) {
    const txt = s.textContent.replace(/\\\//g, "/");
    if (!/video|player|embed|server|iframe/i.test(txt)) continue;
    let n = 0;
    for (const m of txt.matchAll(/https?:\/\/[^"'\s<>\\]+/g)) {
      const u = m[0];
      if (!EMBED_HOSTS.test(u) || /\.(js|css|png|jpe?g|gif|svg|webp|woff2?)(\?|$)/i.test(u)) continue;
      if (n++ >= 15) break;
      // Nearest preceding key like "SUB": [...] or "LAT": [...]
      const before = txt.slice(Math.max(0, (m.index ?? 0) - 400), m.index);
      const keys = [...before.matchAll(/["']?([A-Za-z\u00C0-\u017F_]{2,20})["']?\s*[:=]\s*[\[{]/g)];
      const key = keys.at(-1)?.[1];
      if (isSpanishSub(key) || isSpanishSub(txt.slice(Math.max(0, (m.index ?? 0) - 80), m.index))) esSub.add(u);
      add(u, langFromText(key));
    }
  }
  curEl = null;
  // Spanish-subtitle servers (e.g. Yuki) replace every other subtitled server.
  const keepSub = (u: string) => urls.get(u) === "dub" || !esSub.size || esSub.has(u);
  return [...urls.keys()]
    .filter(keepSub)
    .filter((u) => {
      try {
        const x = new URL(u);
        return x.hostname.includes(".") && x.pathname.length > 2;
      } catch {
        return false;
      }
    })
    .filter(
      (u) =>
        !/doubleclick|googlesyndication|google-analytics|googletagmanager|facebook\.com\/plugins|disqus|recaptcha|\.(js|css|png|jpe?g|gif|svg|webp)(\?|$)/i.test(u),
    )
    // Highest quality first: direct HLS/MP4 and HD hosts lead, so the player opens the best one.
    .map((u, i) => ({ u, i, q: qualityScore(u) }))
    .sort((a, b) => b.q - a.q || a.i - b.i)
    .map((x) => x.u)
    .slice(0, 30)
    .map((u) => (urls.get(u) === "dub" ? `${u}#av-lang=dub` : u));
}

/** Episode lists that are only defined in JavaScript (e.g. `var episodes = [[12,id],...]`). */
function scriptEpisodes(raw: string, base: string): DiscoveredEpisode[] {
  const info = /anime_info\s*=\s*\[([^\]]+)\]/.exec(raw);
  const list = /var\s+episodes\s*=\s*(\[\s*\[[\s\S]*?\]\s*\])\s*;/.exec(raw);
  if (!info || !list) return [];
  try {
    const parts = JSON.parse(`[${info[1]}]`) as string[];
    const slug = parts[2] ?? parts[parts.length - 1];
    const arr = JSON.parse(list[1]!) as number[][];
    const origin = new URL(base).origin;
    return arr.map((row) => {
      const n = Number(row[0]);
      const url = `${origin}/ver/${slug}-${n}`;
      return { key: `s1e${n}`, season: null, number: n, title: `Episode ${n}`, url, playback: [] };
    });
  } catch {
    return [];
  }
}

function parseNumber(s: string | null | undefined): number | null {
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

type PageInfo = {
  url: string;
  title: string | null;
  description: string | null;
  cover: string | null;
  isContent: boolean;
  isMovie: boolean;
  episodes: DiscoveredEpisode[];
  playback: string[];
  cards: Card[];
  listedUrls: string[];
  feedLinks: string[];
  seasonLinks: { url: string; season: number }[];
};

function episodeKey(season: number | null, number: number | null, url: string | null, title: string | null) {
  if (number !== null) return `s${season ?? 1}e${number}`;
  if (url) return `u:${stableUrlKey(url)}`;
  return `t:${(title ?? "").toLowerCase()}`;
}

function analyzeHtml(page: Page): PageInfo {
  const root = parse(page.body, { comment: false });
  const base = page.url;
  const ld = readJsonLd(root);

  const contentLd = ld.find((o) =>
    ldTypes(o).some((t) => ["TVSeries", "Movie", "CreativeWorkSeries", "TVSeason", "VideoObject", "Series", "PodcastSeries"].includes(t)),
  );
  const ogType = meta(root, "og:type") ?? "";

  const title = clean(
    ldString(contentLd?.["name"]) ??
      meta(root, "og:title", "twitter:title") ??
      root.querySelector("h1")?.textContent ??
      root.querySelector("title")?.textContent,
  );
  const description = clean(
    ldString(contentLd?.["description"]) ?? meta(root, "og:description", "description", "twitter:description"),
    5000,
  );
  const cover = absolute(
    ldString(contentLd?.["image"]) ?? ldString(contentLd?.["thumbnailUrl"]) ?? meta(root, "og:image", "og:image:url", "twitter:image"),
    base,
  );

  // episodes from JSON-LD
  const episodes = new Map<string, DiscoveredEpisode>();
  const pushEp = (ep: DiscoveredEpisode) => {
    const prev = episodes.get(ep.key);
    if (!prev) episodes.set(ep.key, ep);
    else
      episodes.set(ep.key, {
        ...prev,
        title: prev.title ?? ep.title,
        url: prev.url ?? ep.url,
        playback: [...new Set([...prev.playback, ...ep.playback])],
      });
  };

  for (const o of ld) {
    if (!ldTypes(o).some((t) => t === "TVEpisode" || t === "Episode" || t === "PodcastEpisode")) continue;
    const num = parseNumber(String(o["episodeNumber"] ?? ""));
    const partOf = o["partOfSeason"] as Json | undefined;
    const season = parseNumber(String(partOf?.["seasonNumber"] ?? "")) ;
    const url = absolute(ldString(o["url"]), base);
    const t = clean(ldString(o["name"]));
    pushEp({ key: episodeKey(season, num, url, t), season, number: num, title: t, url, playback: [] });
  }
  for (const o of ld) {
    const seasons = (Array.isArray(o["containsSeason"]) ? o["containsSeason"] : o["containsSeason"] ? [o["containsSeason"]] : []) as Json[];
    for (const s of seasons) {
      const sn = parseNumber(String(s["seasonNumber"] ?? ""));
      const eps = (Array.isArray(s["episode"]) ? s["episode"] : s["episode"] ? [s["episode"]] : []) as Json[];
      for (const e of eps) {
        const num = parseNumber(String(e["episodeNumber"] ?? ""));
        const url = absolute(ldString(e["url"]), base);
        const t = clean(ldString(e["name"]));
        pushEp({ key: episodeKey(sn, num, url, t), season: sn, number: num, title: t, url, playback: [] });
      }
    }
  }

  // episodes and cards from links
  const cards: Card[] = [];
  const seasonLinks = new Map<string, { url: string; season: number }>();
  const pageKey = stableUrlKey(base);
  let currentSeason: number | null = null;
  for (const el of root.querySelectorAll("h2, h3, h4, button, li, a, option")) {
    const tag = el.tagName;
    if (tag !== "A") {
      const st = el.childNodes.length < 4 ? el.textContent : "";
      const m = st && st.length < 40 ? SEASON.exec(st) : null;
      if (m && /temporada|season/i.test(st)) currentSeason = Number(m[1]);
      continue;
    }
    const url = absolute(el.getAttribute("href"), base);
    if (!url || !sameSite(url, base) || stableUrlKey(url) === pageKey) continue;
    const text = clean(decodeEntities(el.textContent)) ?? clean(el.getAttribute("title")) ?? "";
    const path = new URL(url).pathname;
    const img = el.querySelector("img");
    const textMatch = EP_TEXT.exec(text);
    // Child or sibling numbered paths: /series/slug/12 or /ver/slug-12
    const basePath = new URL(base).pathname.replace(/\/+$/, "");
    const slug = basePath.split("/").pop() ?? "";
    const childNum =
      (basePath && path.replace(/\/+$/, "").startsWith(basePath + "/") && /^\/(\d{1,4})$/.exec(path.replace(/\/+$/, "").slice(basePath.length))) ||
      (slug.length > 2 && new RegExp(`/${slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(\\d{1,4})/?$`).exec(path)) ||
      null;
    const hrefMatch = EP_HREF.exec(path) ?? childNum;
    const looksEpisode = !!(textMatch || hrefMatch);
    if (!looksEpisode) {
      const sl = (text.length < 60 && /temporada|season|\bS\d/i.test(text) ? SEASON.exec(text) : null) ?? /(?:temporada|season)[-_/]?(\d{1,3})(?:\/|$|[-_])/i.exec(path);
      const sn = sl ? Number(sl[1]) : 0;
      if (sn > 0 && sn < 100) {
        const k = stableUrlKey(url);
        if (!seasonLinks.has(k)) seasonLinks.set(k, { url, season: sn });
        continue;
      }
    }
    if (looksEpisode) {
      const num = parseNumber(textMatch?.[1] ?? hrefMatch?.[1] ?? TRAILING_NUM.exec(path)?.[1]);
      const sm = SEASON.exec(text) ?? /(?:temporada|season)[-_/]?(\d{1,3})/i.exec(path);
      const season = sm ? Number(sm[1]) : currentSeason;
      const epTitle = text && text.length < 200 ? text : null;
      pushEp({ key: episodeKey(season, num, url, epTitle), season, number: num, title: epTitle, url, playback: [] });
    } else if (img) {
      const image = absolute(img.getAttribute("data-src") ?? img.getAttribute("data-lazy-src") ?? img.getAttribute("src"), base);
      const t = clean(img.getAttribute("alt")) ?? clean(el.getAttribute("title")) ?? clean(text);
      if (path.split("/").filter(Boolean).length >= 1) cards.push({ url, title: t, image });
    }
  }

  for (const data of readEmbeddedJson(root)) walkEmbedded(data, base, cards);
  for (const ep of scriptEpisodes(page.body, base)) pushEp(ep);

  const listedUrls: string[] = [];
  for (const o of ld) {
    if (!ldTypes(o).includes("ItemList")) continue;
    const items = (Array.isArray(o["itemListElement"]) ? o["itemListElement"] : []) as Json[];
    for (const it of items) {
      const u = absolute(ldString(it["url"]) ?? ldString(it["item"]), base);
      if (u && sameSite(u, base)) listedUrls.push(u);
    }
  }

  const feedLinks = root
    .querySelectorAll('link[type="application/rss+xml"], link[type="application/atom+xml"]')
    .map((l) => absolute(l.getAttribute("href"), base))
    .filter((x): x is string => !!x);

  const playback = extractPlayback(root, page.body, base, ld);
  const isMovie = !!contentLd && ldTypes(contentLd).some((t) => t === "Movie" || t === "VideoObject") || ogType === "video.movie";
  const isContent = !!contentLd || ogType.startsWith("video.") || episodes.size >= 2;

  return {
    url: base,
    title,
    description,
    cover,
    isContent,
    isMovie,
    episodes: [...episodes.values()],
    playback,
    cards,
    listedUrls,
    feedLinks,
    seasonLinks: [...seasonLinks.values()],
  };
}

/* ---------------- feeds and sitemaps ---------------- */

function xmlTag(block: string, tag: string) {
  const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(block);
  if (!m) return null;
  return decodeEntities((m[1] ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim());
}

function parseFeed(page: Page): DiscoveredContent | null {
  const xml = page.body;
  const isAtom = /<feed[\s>]/i.test(xml);
  const items = xml.match(isAtom ? /<entry[\s\S]*?<\/entry>/gi : /<item[\s\S]*?<\/item>/gi) ?? [];
  const head = xml.split(isAtom ? /<entry/i : /<item/i)[0] ?? "";
  const title = clean(xmlTag(head, "title"));
  if (!title || items.length === 0) return null;
  const episodes: DiscoveredEpisode[] = items.slice(0, 500).map((it, i) => {
    const t = clean(xmlTag(it, "title"));
    const link =
      (isAtom ? /<link[^>]*href="([^"]+)"/i.exec(it)?.[1] : xmlTag(it, "link")) ?? null;
    const url = absolute(link, page.url);
    const enclosure = /<enclosure[^>]*url="([^"]+)"/i.exec(it)?.[1] ?? /<media:content[^>]*url="([^"]+)"/i.exec(it)?.[1];
    const num = parseNumber(EP_TEXT.exec(t ?? "")?.[1]) ?? parseNumber(xmlTag(it, "itunes:episode"));
    const season = parseNumber(xmlTag(it, "itunes:season"));
    return {
      key: episodeKey(season, num, url, t ?? `item-${i}`),
      season,
      number: num,
      title: t,
      url,
      playback: enclosure ? [decodeEntities(enclosure)] : [],
    };
  });
  return {
    key: stableUrlKey(page.url),
    title,
    description: clean(xmlTag(head, "description") ?? xmlTag(head, "subtitle"), 5000),
    cover: absolute(/<itunes:image[^>]*href="([^"]+)"/i.exec(head)?.[1] ?? xmlTag(xmlTag(head, "image") ?? "", "url"), page.url),
    url: absolute(xmlTag(head, "link"), page.url) ?? page.url,
    kind: "series",
    episodes: [...episodes].reverse(),
  };
}

async function sitemapUrls(base: string): Promise<string[]> {
  const origin = new URL(base).origin;
  try {
    const page = await fetchPage(`${origin}/sitemap.xml`);
    let locs = (page.body.match(/<loc>([\s\S]*?)<\/loc>/gi) ?? []).map((l) => decodeEntities(l.replace(/<\/?loc>/gi, "").trim()));
    if (/<sitemapindex/i.test(page.body) && locs.length) {
      const child = await fetchPage(locs[0]!);
      locs = (child.body.match(/<loc>([\s\S]*?)<\/loc>/gi) ?? []).map((l) => decodeEntities(l.replace(/<\/?loc>/gi, "").trim()));
    }
    return locs.filter((u) => sameSite(u, base));
  } catch {
    return [];
  }
}

/* ---------------- orchestration ---------------- */

function sortEpisodes(eps: DiscoveredEpisode[]) {
  return eps
    .map((e, i) => ({ e, i }))
    .sort((a, b) => {
      const sa = a.e.season ?? 1;
      const sb = b.e.season ?? 1;
      if (sa !== sb) return sa - sb;
      if (a.e.number !== null && b.e.number !== null && a.e.number !== b.e.number) return a.e.number - b.e.number;
      if (a.e.number === null && b.e.number !== null) return 1;
      if (b.e.number === null && a.e.number !== null) return -1;
      return a.i - b.i;
    })
    .map((x) => x.e);
}

const MAX_SEASONS = 30;

/** Fetches every linked season of a series and merges its chapters (deduped by season+number). */
async function expandSeasons(info: PageInfo, warnings: string[], countPage: () => void) {
  const selfSeason = SEASON.exec(info.title ?? "")?.[1] ?? /(?:temporada|season)[-_/]?(\d{1,3})/i.exec(new URL(info.url).pathname)?.[1];
  const fix = (e: DiscoveredEpisode, sn: number | null) => {
    if (e.season == null && sn != null) {
      e.season = sn;
      e.key = episodeKey(sn, e.number, e.url, e.title);
    }
    return e;
  };
  const own = selfSeason ? Number(selfSeason) : info.seasonLinks.length ? 1 : null;
  const keys = new Set<string>();
  info.episodes = info.episodes.map((e) => fix(e, own)).filter((e) => !keys.has(e.key) && !!keys.add(e.key));
  const seen = new Set([stableUrlKey(info.url)]);
  const queue = [...info.seasonLinks];
  let fetched = 0;
  while (queue.length && fetched < MAX_SEASONS) {
    const batch = queue.splice(0, CONCURRENCY).filter((l) => !seen.has(stableUrlKey(l.url)) && seen.add(stableUrlKey(l.url)));
    const pages = await pool(batch, CONCURRENCY, async (l) => {
      try {
        const page = await fetchPage(l.url);
        countPage();
        return { l, sub: isXml(page) ? null : analyzeHtml(page) };
      } catch (e) {
        warnings.push(`Season ${l.season}: ${(e as Error).message}`);
        return { l, sub: null };
      }
    });
    fetched += batch.length;
    for (const { l, sub } of pages) {
      if (!sub) continue;
      for (const e of sub.episodes) {
        if (e.season != null && e.season !== l.season && sub.seasonLinks.length) e.season = null;
        fix(e, l.season);
        if (e.season !== l.season) { e.season = l.season; e.key = episodeKey(l.season, e.number, e.url, e.title); }
        if (!keys.has(e.key)) { keys.add(e.key); info.episodes.push(e); }
      }
      if (!sub.episodes.length && sub.playback.length) {
        const e = { key: episodeKey(l.season, 1, sub.url, sub.title), season: l.season, number: 1, title: sub.title, url: sub.url, playback: sub.playback };
        if (!keys.has(e.key)) { keys.add(e.key); info.episodes.push(e); }
      }
      for (const nl of sub.seasonLinks) if (!seen.has(stableUrlKey(nl.url))) queue.push(nl);
    }
  }
  if (selfSeason && info.title) info.title = info.title.replace(/[\s:\-–·|]*(?:temporada|season)\s*\d{1,3}\b.*$/i, "").trim() || info.title;
}

function toContent(info: PageInfo, fallback?: Card): DiscoveredContent | null {
  const title = info.title ?? fallback?.title ?? null;
  if (!title) return null;
  let episodes = info.episodes;
  if (episodes.length === 0 && info.playback.length > 0) {
    episodes = [{ key: "s1e1", season: null, number: 1, title, url: info.url, playback: info.playback }];
  }
  return {
    key: stableUrlKey(info.url),
    title,
    description: info.description,
    cover: info.cover ?? fallback?.image ?? null,
    url: info.url,
    kind: info.isMovie && episodes.length <= 1 ? "movie" : "series",
    episodes: sortEpisodes(episodes),
  };
}

const isXml = (p: Page) => /xml|rss|atom/i.test(p.contentType) || /^\s*<\?xml/.test(p.body);

/** "aishiteru-game-wo-owarasetai-2-episodio-3" -> base slug + season. */
function episodeSlug(url: string): { base: string; season: number | null } | null {
  let seg = "";
  try { seg = decodeURIComponent(new URL(url).pathname).toLowerCase().split("/").filter(Boolean).pop() ?? ""; } catch { return null; }
  const m = /^(.+?)(?:-(\d{1,2})(?:nd|rd|th|st)?)?-(?:episodio|episode|capitulo|cap|ep)-\d{1,4}(?:\D|$)/.exec(seg);
  if (!m || m[1]!.length < 3) return null;
  return { base: m[1]!, season: m[2] ? Number(m[2]) : null };
}

function slugSeason(url: string | null, base: string): number | null | undefined {
  if (!url) return undefined;
  const s = episodeSlug(url);
  if (s) return s.base === base ? (s.season ?? 1) : undefined;
  try {
    const seg = decodeURIComponent(new URL(url).pathname).toLowerCase();
    return seg.includes(base) ? null : undefined;
  } catch { return undefined; }
}

/** Episode URL pasted: keep only that series (all its seasons), never unrelated videos. */
async function discoverFocused(url: string, rootPage: Page, root: PageInfo, slug: { base: string; season: number | null }, expand: boolean, report: (p: SyncProgress) => Promise<void>, warnings: string[], count: () => void): Promise<DiscoveryResult | null> {
  const { base } = slug;
  const related = (u: string | null) => slugSeason(u, base) !== undefined;
  const titleFromSlug = base.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  const selfEp: DiscoveredEpisode = { key: "self", season: slug.season ?? 1, number: null, title: null, url, playback: root.playback };
  const num = /-(?:episodio|episode|capitulo|cap|ep)-(\d{1,4})/i.exec(url);
  selfEp.number = num ? Number(num[1]) : 1;
  selfEp.key = episodeKey(selfEp.season, selfEp.number, url, null);

  let info: PageInfo = root;
  if (expand) {
    // Find the series page linked from the episode (path contains the slug, not an episode link).
    const hrefs = [...rootPage.body.matchAll(/href=["']([^"'#]+)["']/gi)].map((m) => absolute(m[1], rootPage.url)).filter((h): h is string => !!h);
    const seriesUrl = hrefs.find((h) => { try { const p = decodeURIComponent(new URL(h).pathname).toLowerCase(); return sameSite(h, url) && p.includes(base) && !episodeSlug(h) && !EP_HREF.test(p); } catch { return false; } });
    if (seriesUrl) {
      try { const pg = await fetchPage(seriesUrl); count(); if (!isXml(pg)) info = analyzeHtml(pg); } catch (e) { warnings.push(`Series page: ${(e as Error).message}`); }
    }
    info.episodes = info.episodes.filter((e) => related(e.url));
    info.seasonLinks = info.seasonLinks.filter((l) => related(l.url) || /temporada|season/i.test(l.url));
    if (info.seasonLinks.length) await expandSeasons(info, warnings, count);
  } else {
    info = { ...root, episodes: [], seasonLinks: [] };
  }
  const eps = new Map<string, DiscoveredEpisode>();
  for (const e of info.episodes) {
    if (!related(e.url)) continue;
    const ss = slugSeason(e.url, base);
    const season = typeof ss === "number" ? ss : e.season ?? 1;
    const key = episodeKey(season, e.number, e.url, e.title);
    if (!eps.has(key)) eps.set(key, { ...e, season, key });
  }
  if (!eps.has(selfEp.key) || !expand) eps.set(selfEp.key, { ...(eps.get(selfEp.key) ?? selfEp), playback: root.playback.length ? root.playback : eps.get(selfEp.key)?.playback ?? [] });
  const title = (info !== root ? info.title : null)?.replace(/[\s:\-–·|]*(?:episodio|episode|cap[ií]tulo)\s*\d+.*$/i, "").trim() || titleFromSlug;
  const c: DiscoveredContent = {
    key: info !== root ? stableUrlKey(info.url) : `slug:${base}`,
    title,
    description: info.description ?? root.description,
    cover: info.cover ?? root.cover,
    url: info.url,
    kind: "series",
    episodes: sortEpisodes([...eps.values()]),
  };
  if (expand) await enrichPlayback([c], warnings, report, count);
  return { contents: [c], warnings, pagesFetched: 0 };
}

export async function discover(url: string, onProgress?: (p: SyncProgress) => void | Promise<void>, opts: { expand?: boolean } = {}): Promise<DiscoveryResult> {
  const warnings: string[] = [];
  let pagesFetched = 0;
  const report = async (p: SyncProgress) => {
    try {
      await onProgress?.(p);
    } catch {
      /* progress is best effort */
    }
  };

  await report({ stage: "Fetching page", done: 0, total: 1 });
  const rootPage = await fetchPage(url);
  pagesFetched++;

  if (isXml(rootPage)) {
    const feed = parseFeed(rootPage);
    if (feed) return { contents: [feed], warnings, pagesFetched };
    const locs = (rootPage.body.match(/<loc>([\s\S]*?)<\/loc>/gi) ?? []).map((l) => l.replace(/<\/?loc>/gi, "").trim());
    if (!locs.length) throw new FetchError("The XML document could not be read", "invalid");
  }
  if (/json/i.test(rootPage.contentType)) {
    try {
      JSON.parse(rootPage.body);
    } catch {
      throw new FetchError("Invalid JSON response", "invalid");
    }
  }

  const root = isXml(rootPage) ? null : analyzeHtml(rootPage);

  const slug = root ? episodeSlug(url) : null;
  if (root && slug) {
    const r = await discoverFocused(url, rootPage, root, slug, opts.expand !== false, report, warnings, () => pagesFetched++);
    if (r) return { ...r, pagesFetched };
  }

  // Single content page
  if (root && root.isContent && (root.episodes.length >= 2 || root.cards.length < 3)) {
    await expandSeasons(root, warnings, () => pagesFetched++);
    const c = toContent(root);
    if (c) {
      await enrichPlayback([c], warnings, report, () => pagesFetched++);
      return { contents: [c], warnings, pagesFetched };
    }
  }

  // Catalog: gather candidates
  const cardsByKey = new Map<string, Card>();
  const addCandidate = (card: Card) => {
    const k = stableUrlKey(card.url);
    const prev = cardsByKey.get(k);
    cardsByKey.set(k, prev ? { url: prev.url, title: prev.title ?? card.title, image: prev.image ?? card.image } : card);
  };
  root?.listedUrls.forEach((u) => addCandidate({ url: u, title: null, image: null }));
  root?.cards.forEach(addCandidate);

  if (cardsByKey.size === 0 && root?.feedLinks.length) {
    try {
      const feedPage = await fetchPage(root.feedLinks[0]!);
      pagesFetched++;
      const feed = parseFeed(feedPage);
      if (feed) return { contents: [feed], warnings, pagesFetched };
    } catch (e) {
      warnings.push(`Feed: ${(e as Error).message}`);
    }
  }
  if (cardsByKey.size === 0) {
    const locs = isXml(rootPage)
      ? (rootPage.body.match(/<loc>([\s\S]*?)<\/loc>/gi) ?? []).map((l) => l.replace(/<\/?loc>/gi, "").trim())
      : await sitemapUrls(url);
    locs.filter((u) => !EP_HREF.test(new URL(u).pathname)).slice(0, MAX_CONTENT_PAGES * 2).forEach((u) => addCandidate({ url: u, title: null, image: null }));
  }

  const candidates = [...cardsByKey.values()].slice(0, MAX_CONTENT_PAGES);
  if (candidates.length < cardsByKey.size) warnings.push(`Only the first ${MAX_CONTENT_PAGES} items were analyzed in this run.`);

  let done = 0;
  await report({ stage: "Analyzing content pages", done, total: candidates.length });
  const infos = await pool(candidates, CONCURRENCY, async (card) => {
    try {
      const page = await fetchPage(card.url);
      pagesFetched++;
      return { card, info: isXml(page) ? null : analyzeHtml(page) };
    } catch (e) {
      warnings.push(`${card.url}: ${(e as Error).message}`);
      return { card, info: null };
    } finally {
      await report({ stage: "Analyzing content pages", done: ++done, total: candidates.length });
    }
  });

  await pool(infos.filter((x) => x.info?.seasonLinks.length), CONCURRENCY, (x) => expandSeasons(x.info!, warnings, () => pagesFetched++));
  const contents = new Map<string, DiscoveredContent>();
  for (const { card, info } of infos) {
    if (!info) continue;
    if (!info.isContent && info.episodes.length === 0 && info.playback.length === 0) continue;
    const c = toContent(info, card);
    if (c && !contents.has(c.key)) contents.set(c.key, c);
  }

  if (contents.size === 0 && root) {
    const c = toContent(root);
    if (c && (c.episodes.length > 0 || root.isContent)) contents.set(c.key, c);
  }

  const list = [...contents.values()];
  await enrichPlayback(list, warnings, report, () => pagesFetched++);
  if (list.length === 0) warnings.push("No video content was detected on this page.");
  return { contents: list, warnings, pagesFetched };
}

async function enrichPlayback(
  contents: DiscoveredContent[],
  warnings: string[],
  report: (p: SyncProgress) => Promise<void>,
  countPage: () => void,
) {
  const targets = contents
    .flatMap((c) => c.episodes)
    .filter((e) => e.url && e.playback.length === 0)
    .slice(0, MAX_EPISODE_PAGES);
  if (!targets.length) return;
  let done = 0;
  await report({ stage: "Detecting playback", done, total: targets.length });
  let failures = 0;
  await pool(targets, CONCURRENCY, async (ep) => {
    try {
      const page = await fetchPage(ep.url!);
      countPage();
      const root = parse(page.body, { comment: false });
      ep.playback = extractPlayback(root, page.body, page.url, readJsonLd(root));
      if (!ep.title) ep.title = clean(meta(root, "og:title") ?? root.querySelector("h1")?.textContent);
    } catch {
      failures++;
    } finally {
      await report({ stage: "Detecting playback", done: ++done, total: targets.length });
    }
  });
  if (failures) warnings.push(`${failures} chapter page(s) could not be read for playback links.`);
}
