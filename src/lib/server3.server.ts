// Server 3 ("takeover"): resolve an embed page to its direct video resource so the in-app player can play it.
import { createHmac } from "node:crypto";

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
export type Resolved = { url: string; referer: string; hls: boolean };

const secret = () => process.env["ADMIN_SESSION_SECRET"] || process.env["LOVABLE_CRON_SECRET"] || "s3";
export const sign = (u: string, r: string) => createHmac("sha256", secret()).update(`${u}\n${r}`).digest("hex").slice(0, 32);
export const proxied = (u: string, r: string) =>
  `/api/public/s3?u=${encodeURIComponent(u)}&r=${encodeURIComponent(r)}&s=${sign(u, r)}`;

// MP4Upload / OK.ru media reject requests without their own Referer (browsers can't send it), and MP4Upload
// serves from a non-standard port. These must go through the signed pass-through route.
export const needsProxy = (u: string) =>
  /mp4upload\.com|okcdn\.ru|vkuser|mycdn\.me|yourupload\.com|vidcache/i.test(u) ||
  (/^https?:\/\/[^/]+:\d+/.test(u) && !/^https?:\/\/[^/]+:(80|443)\//.test(u));

const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/\\\//g, "/").replace(/\\u0026/g, "&");

async function page(url: string) {
  const r = await fetch(url, { headers: { "user-agent": UA, referer: new URL(url).origin + "/" }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

function generic(html: string): { url: string; hls: boolean } | null {
  const h = unesc(html);
  const m3 = h.match(/https?:[^"'\s<>]+?\.m3u8(?=[?"'\s<>]|$)[^"'\s<>]*/i);
  if (m3) return { url: m3[0], hls: true };
  const mp = h.match(/https?:[^"'\s<>]+?\.mp4(?=[?"'\s<>]|$)[^"'\s<>]*/i);
  if (mp) return { url: mp[0], hls: false };
  return null;
}

async function okru(url: string): Promise<Resolved | null> {
  const html = await page(url);
  const opt = html.match(/data-options="([^"]+)"/)?.[1];
  if (opt) {
    try {
      const o = JSON.parse(unesc(opt));
      const md = typeof o?.flashvars?.metadata === "string" ? JSON.parse(o.flashvars.metadata) : o?.flashvars?.metadata;
      if (md?.hlsManifestUrl) return { url: md.hlsManifestUrl, referer: "https://ok.ru/", hls: true };
      const vids = (md?.videos ?? []) as { name: string; url: string }[];
      const order = ["full", "hd", "sd", "low", "lowest", "mobile"];
      const best = vids.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))[0];
      if (best?.url) return { url: best.url, referer: "https://ok.ru/", hls: false };
    } catch { /* fall through */ }
  }
  const g = generic(html);
  return g ? { ...g, referer: "https://ok.ru/" } : null;
}

async function yourupload(url: string): Promise<Resolved | null> {
  const html = await page(url);
  const f = html.match(/file\s*:\s*['"]([^'"]+)['"]/)?.[1] ?? html.match(/property="og:video"\s+content="([^"]+)"/)?.[1];
  const ref = "https://www.yourupload.com/";
  if (f) return { url: f.startsWith("//") ? `https:${f}` : f, referer: ref, hls: /\.m3u8/i.test(f) };
  const g = generic(html);
  return g ? { ...g, referer: ref } : null;
}

async function anyPage(url: string): Promise<Resolved | null> {
  const html = await page(url);
  const src = html.match(/(?:src|file)\s*[:=]\s*["'](https?:[^"']+\.(?:mp4|m3u8)[^"']*)["']/i)?.[1];
  const g = src ? { url: src, hls: /\.m3u8/i.test(src) } : generic(html);
  return g ? { ...g, referer: new URL(url).origin + "/" } : null;
}

// Dean Edwards p,a,c,k,e,d unpacker (used by MP4Upload and similar hosts on some pages).
function unpack(html: string): string {
  const out: string[] = [];
  const re = /eval\(function\(p,a,c,k,e,[rd]\)[\s\S]*?\}\('([\s\S]*?)',(\d+),(\d+),'([\s\S]*?)'\.split\('\|'\)/g;
  for (const m of html.matchAll(re)) {
    let [, p, a, c, k] = m as unknown as [string, string, string, string, string];
    const base = Number(a), keys = k.split("|");
    let n = Number(c);
    const enc = (x: number): string => (x < base ? "" : enc(Math.floor(x / base))) + ((x = x % base) > 35 ? String.fromCharCode(x + 29) : x.toString(36));
    while (n--) { const kw = keys[n]; if (kw) p = p.replace(new RegExp(`\\b${enc(n)}\\b`, "g"), kw); }
    out.push(p.replace(/\\'/g, "'"));
  }
  return out.join("\n");
}

async function mp4upload(url: string): Promise<Resolved | null> {
  const ref = "https://www.mp4upload.com/";
  const html = await page(url);
  const all = html + "\n" + unpack(html);
  const m = all.match(/player\.src\(\{[\s\S]*?src:\s*["']([^"']+)["']/)?.[1]
    ?? all.match(/(?:src|file)\s*[:=]\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8)[^"']*)["']/i)?.[1];
  if (m) return { url: m, referer: ref, hls: /\.m3u8/i.test(m) };
  const g = generic(all);
  return g ? { ...g, referer: ref } : null;
}

async function once(url: string): Promise<Resolved | null> {
  if (/\.(m3u8)(\?|$)/i.test(url)) return { url, referer: new URL(url).origin + "/", hls: true };
  if (/\.(mp4|webm)(\?|$)/i.test(url)) return { url, referer: new URL(url).origin + "/", hls: false };
  if (/ok\.ru\//i.test(url)) return okru(url);
  if (/yourupload\.com\//i.test(url)) return yourupload(url);
  if (/mp4upload\.com\//i.test(url)) return mp4upload(url);
  if (/byselapuix\.com\//i.test(url)) return null; // encrypted SPA player, not extractable
  return anyPage(url);
}

// Retries transient host failures so a single slow response doesn't lose a playable source.
export async function resolveEmbed(url: string): Promise<Resolved | null> {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await once(url);
      if (r || /byselapuix\.com\//i.test(url)) return r;
    } catch (e) {
      if (i === 2) throw e;
    }
    await new Promise((res) => setTimeout(res, 400 * (i + 1)));
  }
  return null;
}
