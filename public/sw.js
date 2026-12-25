// Intelligent Embodiment admin PWA service worker.
// Handles installability + web-push notifications (sent from lib/push.ts).

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// A no-op fetch handler keeps the app installable; navigation stays online.
self.addEventListener("fetch", () => {});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: "Intelligent Embodiment", body: event.data && event.data.text() };
  }
  const title = data.title || "Intelligent Embodiment";
  const options = {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png", // its shape alone is shown, at the top of an Android screen
    tag: data.tag || undefined,
    data: { url: data.url || "/admin" },
    vibrate: [80, 40, 80],
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(show(event.notification.data.url));
});

// Go where the notification points: in the admin if it's open somewhere, which
// opens the section and reloads it, or else in a new window.
async function show(url) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const admin = windows.find((w) => new URL(w.url).pathname === "/admin");
  if (!admin) return self.clients.openWindow(url);
  admin.postMessage({ show: url });
  return admin.focus();
}
