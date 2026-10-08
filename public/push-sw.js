// Push-only service worker (no caching). Shows system notifications for new content.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: "AniVell", body: event.data && event.data.text() }; }
  const opts = {
    body: d.body || "",
    icon: d.image || "/apple-touch-icon.png",
    image: d.image || undefined,
    badge: "/favicon.png",
    tag: d.tag,
    data: { url: d.url || "/" },
  };
  event.waitUntil(self.registration.showNotification(d.title || "AniVell", opts));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) { c.navigate(url); return c.focus(); }
      }
      return self.clients.openWindow(url);
    }),
  );
});
