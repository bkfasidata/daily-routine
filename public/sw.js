// LifeUp service worker: app shell offline + reminder notifications.
const CACHE = "lifeup-v5";
// Works at "/" and under a sub-path such as GitHub Pages "/daily-routine".
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, "");
const SHELL = ["/", "/calendar", "/tasks", "/habits", "/notes", "/reading", "/gym", "/gym/plans", "/gym/exercises", "/english", "/english/review", "/english/vocab", "/english/placement", "/achievements", "/settings", "/login", "/icon.svg", "/manifest.webmanifest"].map((p) =>
  // the static (GitHub Pages) build serves pages as folders: /calendar/
  BASE && p !== "/" && !p.includes(".") ? BASE + p + "/" : BASE + p,
);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase and other APIs go straight to the network
  if (url.pathname.startsWith(BASE + "/api/")) return;
  if (url.pathname.startsWith(BASE + "/_next/static/") || /\.(png|svg|ico|webmanifest)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })));
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(BASE + "/"))),
    );
  }
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow(BASE + "/calendar"))));
});
