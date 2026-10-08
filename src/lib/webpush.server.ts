/** Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID) using WebCrypto only — runs on Workers. */
const enc = new TextEncoder();

const b64u = {
  enc(buf: ArrayBuffer | Uint8Array) {
    const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let s = "";
    for (const x of b) s += String.fromCharCode(x);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  dec(s: string) {
    const p = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
    return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
  },
};

const concat = (...a: Uint8Array[]) => {
  const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of a) { out.set(x, o); o += x.length; }
  return out;
};

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const key = await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource }, key, len * 8));
}

async function vapidJwt(endpoint: string, pub: string, priv: string) {
  const aud = new URL(endpoint).origin;
  const pubBytes = b64u.dec(pub);
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", d: priv, x: b64u.enc(pubBytes.slice(1, 33)), y: b64u.enc(pubBytes.slice(33, 65)), ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const header = b64u.enc(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u.enc(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:admin@anivell.app" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${header}.${body}`));
  return `${header}.${body}.${b64u.enc(sig)}`;
}

async function encrypt(payload: Uint8Array, p256dh: string, auth: string) {
  const uaPub = b64u.dec(p256dh);
  const authSecret = b64u.dec(auth);
  const local = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, key, concat(payload, new Uint8Array([2])) as BufferSource));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, cipher);
}

export type PushSub = { endpoint: string; p256dh: string; auth: string };

/** Returns HTTP status; 404/410 means the subscription is gone. */
export async function sendPush(sub: PushSub, data: object): Promise<number> {
  const pub = process.env["VAPID_PUBLIC_KEY"]!;
  const priv = process.env["VAPID_PRIVATE_KEY"]!;
  const body = await encrypt(enc.encode(JSON.stringify(data)), sub.p256dh, sub.auth);
  const jwt = await vapidJwt(sub.endpoint, pub, priv);
  const r = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${pub}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "normal",
    },
    body: body as BodyInit,
  });
  return r.status;
}

export type PushEvent = { kind: "newAnime" | "newChapter" | "seriesUpdate"; title: string; cover: string | null; contentId: string; chapters?: number };

const LABELS: Record<string, Record<PushEvent["kind"], string>> = {
  es: { newAnime: "Nuevo anime agregado", newChapter: "Nuevo capítulo disponible", seriesUpdate: "Nueva actualización de una serie" },
  en: { newAnime: "New anime added", newChapter: "New chapter available", seriesUpdate: "New series update" },
  pt: { newAnime: "Novo anime adicionado", newChapter: "Novo capítulo disponível", seriesUpdate: "Nova atualização de série" },
};

/** Sends real events to every subscriber; drops dead subscriptions. Never throws. */
export async function broadcast(events: PushEvent[]) {
  if (!events.length || !process.env["VAPID_PRIVATE_KEY"]) return;
  try {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth, lang").limit(5000);
    if (!subs?.length) return;
    // Max 3 notifications per sync; summarise the rest.
    const top = events.slice(0, 3);
    for (const s of subs) {
      const L = LABELS[s.lang] ?? LABELS["es"]!;
      for (const e of top) {
        const extra = e.kind === "newChapter" && e.chapters && e.chapters > 1 ? ` · +${e.chapters}` : "";
        try {
          const status = await sendPush(s, {
            title: e.title,
            body: `${L[e.kind]}${extra}`,
            image: e.cover,
            url: `/contenido/${e.contentId}`,
            tag: `${e.kind}-${e.contentId}`,
          });
          if (status === 404 || status === 410) {
            await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
            break;
          }
        } catch (err) {
          await db.from("push_subscriptions").update({ last_error: String(err).slice(0, 300) }).eq("endpoint", s.endpoint);
        }
      }
    }
  } catch (e) {
    console.error("push broadcast failed", e);
  }
}
