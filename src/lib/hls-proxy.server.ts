// Signed media proxy: lets the native player send the Referer/Origin headers that AnimeX
// sources require (browsers cannot set them). Only URLs signed by this server are fetched.

const ALLOWED_HEADERS = ["Referer", "Origin", "User-Agent"] as const;
const enc = new TextEncoder();

function b64url(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

let signingKey: CryptoKey | null = null;
async function key() {
  if (signingKey) return signingKey;
  const secret = process.env["ADMIN_SESSION_SECRET"];
  if (!secret) throw new Error("Server configuration error");
  // Never share pending promises between Worker request lifetimes.
  const resolved = await crypto.subtle.importKey("raw", enc.encode(`hls-proxy:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  signingKey = resolved;
  return resolved;
}

async function sig(u: string, h: string) {
  const mac = await crypto.subtle.sign("HMAC", await key(), enc.encode(`${u}\n${h}`));
  return b64url(new Uint8Array(mac));
}

export function encodeHeaders(headers: Record<string, string> | undefined) {
  const clean: Record<string, string> = {};
  for (const k of ALLOWED_HEADERS) {
    const v = Object.entries(headers ?? {}).find(([n]) => n.toLowerCase() === k.toLowerCase())?.[1];
    if (v) clean[k] = v;
  }
  return b64url(enc.encode(JSON.stringify(clean)));
}

export async function proxyPath(url: string, h: string) {
  const u = b64url(enc.encode(url));
  return `/api/public/hls?u=${u}&h=${h}&s=${await sig(u, h)}`;
}

export async function verifyProxy(params: URLSearchParams): Promise<{ url: string; headers: Record<string, string>; h: string } | null> {
  const u = params.get("u"), h = params.get("h"), s = params.get("s");
  if (!u || !h || !s) return null;
  const expected = await sig(u, h);
  if (expected.length !== s.length) return null;
  let diff = 0;
  for (let i = 0; i < s.length; i++) diff |= s.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff) return null;
  try {
    const url = new TextDecoder().decode(fromB64url(u));
    if (!/^https?:\/\//i.test(url)) return null;
    return { url, headers: JSON.parse(new TextDecoder().decode(fromB64url(h))), h };
  } catch { return null; }
}


const RETRY_STATUS = new Set([408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524]);
/** Media hosts hiccup: retry brief upstream failures so one bad answer never stops playback. */
export async function fetchUpstream(url: string, init: RequestInit, opts: { retries?: number; delayMs?: number; timeoutMs?: number } = {}): Promise<Response | null> {
  const { retries = 2, delayMs = 300, timeoutMs = 12_000 } = opts;
  let last: Response | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, delayMs));
    // The timer covers the wait for headers only; a long video body keeps streaming afterwards.
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: ctl.signal });
      clearTimeout(timer);
      if (!RETRY_STATUS.has(res.status) || attempt === retries) return res;
      last = res; void res.body?.cancel().catch(() => {});
    } catch { clearTimeout(timer); }
  }
  return last;
}
