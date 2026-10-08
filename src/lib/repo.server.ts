/**
 * Extension repository reader (Mangayomi / Aniyomi / Tachiyomi-style and generic).
 * Reads a repo index in any common format (JSON, protobuf index.pb, plain text),
 * extracts each source's base URL and registers it as a normal source so the
 * existing URL discovery engine scans its content.
 */
import { fetchPage } from "./discovery.server";

export type RepoSource = {
  key: string; // stable id
  name: string;
  baseUrl: string;
  lang: string | null;
  version: string | null;
  type: "anime" | "manga" | "novel" | "unknown";
  icon: string | null;
  extension: string | null;
};

export type RepoScan = { name: string; format: string; indexUrl: string; extensionCount: number; sources: RepoSource[]; tried: string[] };

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const INDEX_FILES = [
  "anime_index.json", "index.min.json", "index.json", "repo.json", "extensions.json", "sources.json",
  "index.pb", "anime_index.min.json", "manga_index.json", "novel_index.json",
];
const BRANCHES = ["main", "master", "repo", "gh-pages"];
const NOISE_HOSTS = /(^|\.)(github\.com|githubusercontent\.com|jsdelivr\.net|gitlab\.com|githack\.com|statically\.io|google\.com|gstatic\.com|imgur\.com|discord\.(gg|com)|t\.me|ko-fi\.com|patreon\.com|paypal\.com|schema\.org|w3\.org)$/i;

/** Builds the list of index URLs to try for any repo link the admin pastes. */
export function candidateUrls(input: string): string[] {
  const out: string[] = [];
  const add = (u: string) => !out.includes(u) && out.push(u);
  const u = new URL(input.trim());
  const parts = u.pathname.split("/").filter(Boolean);
  const looksFile = /\.(json|pb|txt|js)$/i.test(u.pathname);

  if (u.hostname === "github.com" && parts.length >= 2) {
    const [owner, repo] = parts as [string, string];
    // blob/tree links
    if ((parts[2] === "blob" || parts[2] === "raw") && parts.length > 4) {
      const branch = parts[3]!, path = parts.slice(4).join("/");
      add(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`);
      add(`https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${path}`);
    }
    const sub = parts[2] === "tree" && parts.length > 4 ? { branch: parts[3]!, dir: parts.slice(4).join("/") + "/" } : null;
    const branches = sub ? [sub.branch] : BRANCHES;
    for (const b of branches)
      for (const f of INDEX_FILES) {
        add(`https://raw.githubusercontent.com/${owner}/${repo}/${b}/${sub?.dir ?? ""}${f}`);
      }
    for (const f of INDEX_FILES.slice(0, 4)) add(`https://cdn.jsdelivr.net/gh/${owner}/${repo}/${f}`);
    add(`https://${owner}.github.io/${repo}/index.min.json`);
    add(`https://${owner}.github.io/${repo}/anime_index.json`);
    return out;
  }
  if (u.hostname === "raw.githubusercontent.com" && parts.length >= 4 && !looksFile) {
    const base = `https://raw.githubusercontent.com/${parts.join("/")}/`;
    INDEX_FILES.forEach((f) => add(base + f));
    return [input, ...out];
  }
  add(input.trim());
  if (!looksFile) {
    const base = input.trim().replace(/\/?$/, "/");
    INDEX_FILES.forEach((f) => add(base + f));
  }
  return out;
}

async function fetchBytes(url: string): Promise<{ bytes: Uint8Array; type: string } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 15_000);
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" }, signal: ctrl.signal, redirect: "follow" });
      clearTimeout(t);
      if (r.status === 404) return null;
      if (!r.ok) { await new Promise((s) => setTimeout(s, 700)); continue; }
      const buf = new Uint8Array(await r.arrayBuffer());
      if (!buf.length || buf.length > 20_000_000) return null;
      return { bytes: buf, type: r.headers.get("content-type") ?? "" };
    } catch {
      await new Promise((s) => setTimeout(s, 700));
    }
  }
  return null;
}

/* ---------------- format parsers ---------------- */

function origin(u: unknown): string | null {
  if (typeof u !== "string") return null;
  try {
    const x = new URL(u.trim());
    if (x.protocol !== "http:" && x.protocol !== "https:") return null;
    if (NOISE_HOSTS.test(x.hostname)) return null;
    return x.origin + (x.pathname.length > 1 ? x.pathname.replace(/\/$/, "") : "");
  } catch {
    return null;
  }
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);

function typeOf(o: Record<string, unknown>, parent?: Record<string, unknown>): RepoSource["type"] {
  const it = o["itemType"] ?? parent?.["itemType"];
  if (it === 1 || it === "anime") return "anime";
  if (it === 0 || it === "manga") return "manga";
  if (it === 2 || it === "novel") return "novel";
  if (o["isManga"] === true || parent?.["isManga"] === true) return "manga";
  if (o["isManga"] === false || parent?.["isManga"] === false) return "anime";
  const blob = `${str(o["pkg"]) ?? ""} ${str(parent?.["pkg"]) ?? ""} ${str(o["typeSource"]) ?? ""} ${str(o["type"]) ?? ""}`.toLowerCase();
  if (/anime|animeextension|video|stream/.test(blob)) return "anime";
  if (/manga|comic|novel/.test(blob)) return blob.includes("novel") ? "novel" : "manga";
  return "unknown";
}

/** Walks any JSON shape and collects every object that carries a base URL. */
function parseJson(json: unknown, indexUrl: string): { sources: RepoSource[]; extensions: number; format: string; name: string | null } {
  const sources: RepoSource[] = [];
  let extensions = 0;
  let format = "json";
  const repoBase = indexUrl.replace(/[^/]+$/, "");
  const visit = (node: unknown, parent?: Record<string, unknown>) => {
    if (Array.isArray(node)) return node.forEach((n) => visit(n, parent));
    if (!node || typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    const isExt = !!(o["pkg"] || o["apk"] || o["sourceCodeUrl"] || o["sources"]);
    if (isExt && !parent) extensions++;
    if (o["pkg"] && Array.isArray(o["sources"])) format = "aniyomi/tachiyomi index";
    if (o["sourceCodeUrl"] || o["typeSource"]) format = "mangayomi index";
    const base = origin(o["baseUrl"] ?? o["base_url"] ?? o["baseURL"] ?? o["website"] ?? o["site"] ?? o["domain"] ?? o["homepage"]);
    if (base) {
      if (!parent && !isExt) extensions++;
      const pkg = str(o["pkg"]) ?? str(parent?.["pkg"]);
      const icon = str(o["iconUrl"]) ?? str(o["icon"]) ?? str(parent?.["iconUrl"]) ?? (pkg ? `${repoBase}icon/${pkg}.png` : null);
      sources.push({
        key: str(o["id"]) ?? `${pkg ?? ""}:${base}`,
        name: str(o["name"]) ?? str(parent?.["name"])?.replace(/^(Aniyomi|Tachiyomi|Mihon):\s*/i, "") ?? new URL(base).hostname,
        baseUrl: base,
        lang: str(o["lang"]) ?? str(parent?.["lang"]),
        version: str(o["version"]) ?? str(parent?.["version"]),
        type: typeOf(o, parent),
        icon: icon && /^https?:/.test(icon) ? icon : null,
        extension: pkg ?? str(parent?.["name"]),
      });
    }
    for (const [k, v] of Object.entries(o)) if (v && typeof v === "object") visit(v, k === "sources" ? o : parent ?? (isExt ? o : undefined));
  };
  visit(json);
  const name = json && typeof json === "object" && !Array.isArray(json) ? str((json as Record<string, unknown>)["name"]) : null;
  return { sources, extensions, format, name };
}

/** Minimal protobuf wire decoder: returns every length-delimited UTF-8 string, grouped per message. */
function decodeProto(buf: Uint8Array, depth = 0): { strings: string[]; groups: string[][] } {
  const strings: string[] = [];
  const groups: string[][] = [];
  let i = 0;
  const varint = () => {
    let r = 0, s = 0, b = 0;
    do { if (i >= buf.length) throw new Error("eof"); b = buf[i++]!; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80 && s < 64);
    return r;
  };
  const dec = new TextDecoder("utf-8", { fatal: true });
  try {
    while (i < buf.length) {
      const tag = varint();
      const wt = tag & 7;
      if (wt === 0) varint();
      else if (wt === 1) i += 8;
      else if (wt === 5) i += 4;
      else if (wt === 2) {
        const len = varint();
        if (len < 0 || i + len > buf.length) throw new Error("bad len");
        const slice = buf.subarray(i, i + len);
        i += len;
        let text: string | null = null;
        try { text = dec.decode(slice); } catch { text = null; }
        const printable = text !== null && /^[\x20-\x7e\u00a0-\uffff\s]*$/.test(text);
        if (depth < 6 && len > 1) {
          const sub = (() => { try { return decodeProto(slice, depth + 1); } catch { return null; } })();
          if (sub && sub.strings.length && !(printable && /^https?:\/\//.test(text!))) {
            strings.push(...sub.strings); groups.push(...sub.groups);
            if (sub.strings.length) groups.push(sub.strings);
            continue;
          }
        }
        if (printable && text) strings.push(text);
      } else throw new Error("bad wire type");
    }
  } catch (e) {
    if (depth > 0) throw e;
  }
  return { strings, groups };
}

function parseProto(bytes: Uint8Array): { sources: RepoSource[]; extensions: number } {
  const { groups, strings } = decodeProto(bytes);
  const sources: RepoSource[] = [];
  const seen = new Set<string>();
  const pool = groups.length ? groups : [strings];
  for (const g of pool) {
    for (const s of g) {
      const base = origin(s);
      if (!base || seen.has(base) || /\.(png|jpe?g|webp|svg|apk|json|pb)$/i.test(base)) continue;
      seen.add(base);
      const name = g.find((x) => x.length < 60 && !/^https?:/.test(x) && /[a-z]/i.test(x) && !/^[a-z]{2}(-[A-Z]{2})?$/.test(x) && !/^\d/.test(x)) ?? new URL(base).hostname;
      const lang = g.find((x) => /^(all|[a-z]{2}(-[a-zA-Z]{2})?)$/.test(x)) ?? null;
      const pkg = g.find((x) => /^[a-z][\w]*(\.[\w]+){2,}$/.test(x)) ?? null;
      sources.push({ key: `${pkg ?? ""}:${base}`, name: name.replace(/^(Aniyomi|Tachiyomi|Mihon):\s*/i, ""), baseUrl: base, lang, version: null, type: pkg ? typeOf({ pkg }) : "unknown", icon: null, extension: pkg });
    }
  }
  return { sources, extensions: new Set(sources.map((s) => s.extension ?? s.baseUrl)).size };
}

function parseText(text: string): RepoSource[] {
  const out: RepoSource[] = [];
  const re = /https?:\/\/[^\s"'<>()\]\[,]+/g;
  for (const m of text.match(re) ?? []) {
    const base = origin(m);
    if (!base || /\.(png|jpe?g|webp|svg|apk|json|pb|js|css)$/i.test(base)) continue;
    const root = new URL(base).origin;
    out.push({ key: root, name: new URL(root).hostname.replace(/^www\./, ""), baseUrl: root, lang: null, version: null, type: "unknown", icon: null, extension: null });
  }
  return out;
}

function analyse(bytes: Uint8Array, url: string, ctype: string): { sources: RepoSource[]; extensions: number; format: string; name: string | null } | null {
  const head = new TextDecoder().decode(bytes.subarray(0, 200)).trimStart();
  if (head.startsWith("{") || head.startsWith("[")) {
    try {
      const json = JSON.parse(new TextDecoder().decode(bytes));
      const r = parseJson(json, url);
      if (r.sources.length) return r;
    } catch { /* not JSON after all */ }
  }
  if (/\.pb($|\?)/i.test(url) || /protobuf|octet-stream/i.test(ctype) || !/^[\x09\x0a\x0d\x20-\x7e]/.test(head)) {
    const r = parseProto(bytes);
    if (r.sources.length) return { ...r, format: "protobuf index", name: null };
  }
  const text = new TextDecoder().decode(bytes);
  if (/<html/i.test(text.slice(0, 2000))) return null;
  const t = parseText(text);
  if (t.length) return { sources: t, extensions: t.length, format: "text list", name: null };
  return null;
}

/** Reads a repository link and returns every source it lists. Tries many index locations and formats. */
export async function scanRepository(input: string): Promise<RepoScan> {
  const tried: string[] = [];
  const candidates = candidateUrls(input);
  // Fetch in small parallel batches; first index that yields sources wins, but merge every index found.
  const found: { url: string; r: NonNullable<ReturnType<typeof analyse>> }[] = [];
  for (let i = 0; i < candidates.length; i += 6) {
    const batch = candidates.slice(i, i + 6);
    const res = await Promise.all(batch.map(async (u) => ({ u, b: await fetchBytes(u) })));
    for (const { u, b } of res) {
      tried.push(u);
      if (!b) continue;
      const r = analyse(b.bytes, u, b.type);
      if (r) found.push({ url: u, r });
    }
    if (found.length) break;
  }
  if (!found.length) {
    // Last resort: the page itself through the hardened page fetcher (handles blocks/reader fallback).
    try {
      const page = await fetchPage(input);
      const r = analyse(new TextEncoder().encode(page.html), input, "text/plain");
      if (r) found.push({ url: input, r });
    } catch { /* ignore */ }
  }
  if (!found.length) throw new Error("No extension index was found in this repository.");

  const map = new Map<string, RepoSource>();
  let extensions = 0;
  for (const { r } of found) {
    extensions += r.extensions;
    for (const s of r.sources) {
      const k = s.baseUrl.toLowerCase();
      const prev = map.get(k);
      if (!prev || (prev.type === "unknown" && s.type !== "unknown")) map.set(k, s);
    }
  }
  const first = found[0]!;
  let name = first.r.name;
  if (!name) {
    try {
      const u = new URL(input);
      const p = u.pathname.split("/").filter(Boolean);
      name = u.hostname === "github.com" && p.length >= 2 ? `${p[0]}/${p[1]}` : u.hostname;
    } catch { name = input; }
  }
  return { name, format: first.r.format, indexUrl: first.url, extensionCount: extensions, sources: [...map.values()], tried };
}

/** Saves a scanned repository: upserts repo row, registers new compatible sources (never deletes). */
export async function registerRepository(url: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const clean = url.trim();
  const { data: existing } = await db.from("extension_repos").select("id").eq("url", clean).maybeSingle();
  let scan: RepoScan;
  try {
    scan = await scanRepository(clean);
  } catch (e) {
    const message = (e as Error).message;
    if (existing) await db.from("extension_repos").update({ last_error: message }).eq("id", existing.id);
    throw e;
  }
  const row = { url: clean, name: scan.name, format: scan.format, index_url: scan.indexUrl, extension_count: scan.extensionCount, source_count: scan.sources.length, last_synced_at: new Date().toISOString(), last_error: null };
  const { data: repo, error } = existing
    ? await db.from("extension_repos").update(row).eq("id", existing.id).select("id").single()
    : await db.from("extension_repos").insert(row).select("id").single();
  if (error || !repo) throw new Error(error?.message ?? "Could not save repository");

  const compatible = scan.sources.filter((s) => s.type === "anime" || s.type === "unknown");
  const { data: current } = await db.from("sources").select("id, url");
  const byUrl = new Map((current ?? []).map((s) => [s.url.replace(/\/$/, "").toLowerCase(), s.id]));
  const newIds: string[] = [];
  for (const s of compatible) {
    const meta = { key: s.key, lang: s.lang, version: s.version, type: s.type, icon: s.icon, extension: s.extension };
    const id = byUrl.get(s.baseUrl.toLowerCase());
    if (id) {
      await db.from("sources").update({ repo_id: repo.id, ext_meta: meta }).eq("id", id);
      continue;
    }
    const { data: ins } = await db
      .from("sources")
      .insert({ name: s.lang ? `${s.name} (${s.lang})` : s.name, url: s.baseUrl, enabled: true, repo_id: repo.id, ext_meta: meta })
      .select("id")
      .single();
    if (ins) { newIds.push(ins.id); byUrl.set(s.baseUrl.toLowerCase(), ins.id); }
  }
  return { repoId: repo.id, name: scan.name, format: scan.format, extensions: scan.extensionCount, found: scan.sources.length, compatible: compatible.length, skipped: scan.sources.length - compatible.length, newSourceIds: newIds };
}
