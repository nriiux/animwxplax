import { getVapidKey, subscribePush, unsubscribePush } from "./push.functions";

export const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const inPreview = () =>
  window.self !== window.top || /^(id-preview--|preview--)/.test(location.hostname) || /lovableproject(-dev)?\.com$/.test(location.hostname);

function keyBytes(b64: string) {
  const p = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4);
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
}

export async function enablePush(lang: string): Promise<"ok" | "denied" | "unsupported"> {
  if (!pushSupported() || inPreview()) return "unsupported";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "denied";
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const key = await getVapidKey();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) as BufferSource });
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await subscribePush({ data: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, lang } });
  return "ok";
}

export async function disablePush() {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await unsubscribePush({ data: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
}

/** Keeps an existing subscription in sync (language changes, re-installs). */
export async function refreshPush(lang: string) {
  if (!pushSupported() || inPreview() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return false;
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await subscribePush({ data: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, lang } }).catch(() => {});
  return true;
}
