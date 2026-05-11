// Smart Restaurant — Service Worker for Web Push.
//
// Single responsibility: receive a push payload from the server and surface
// it as an OS notification, then deep-link into the floor view on tap.
//
// We deliberately do NOT cache app shell here — Next.js already handles
// production caching, and an SW-managed cache would diverge from server
// state in ways that hurt a live floor app. If we ever want offline, that's
// a separate spec.

const FLOOR_URL = "/dashboard/floor";

// Activate immediately when a new SW version is installed. Acceptable here
// because the SW does almost nothing — there's no in-flight state to lose.
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { title: "Notificare", body: event.data.text() };
    }
  }

  const title = payload.title || "Notificare";
  const options = {
    body: payload.body || "",
    icon: "/icon-192.png",
    badge: "/badge-72.png",
    // Vibration pattern is hint-only on Android; iOS ignores it.
    vibrate: [180, 80, 180],
    // Tag: when the server re-sends with the same tag (e.g. another
    // attempt to alert about the same table), the OS replaces the old
    // notification instead of stacking — keeps the lock-screen tidy.
    tag: payload.tag || "srm-general",
    renotify: true,
    requireInteraction: true,
    data: {
      url: payload.url || FLOOR_URL,
      ...(payload.data || {}),
    },
    actions: [{ action: "open", title: "Deschide" }],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || FLOOR_URL;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        // If a tab is already open on the floor, focus it instead of
        // spawning a new one.
        for (const client of clientList) {
          if (client.url.includes("/dashboard/floor") && "focus" in client) {
            client.postMessage({ type: "srm-notification-clicked", url: targetUrl });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return null;
      })
  );
});
