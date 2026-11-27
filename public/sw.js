// Service worker do CineSpin: deixa o app instalável e abrindo rápido/offline.
// - Páginas: rede primeiro, cache como reserva (sempre pega a versão nova).
// - JS/CSS/ícones do app: cache primeiro (os arquivos têm hash no nome).
// - Pôsteres do TMDB: cache primeiro, com limite de itens.
// O Firestore tem seu próprio cache offline (IndexedDB), então não passa por aqui.

const VERSION = "cinespin-v4";
const APP_CACHE = `${VERSION}-app`;
const IMG_CACHE = `${VERSION}-img`;
const MAX_IMAGES = 400;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((c) => c.addAll(["./", "./manifest.webmanifest", "./icon-192.png"])),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trimImages() {
  const cache = await caches.open(IMG_CACHE);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_IMAGES; i++) await cache.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.hostname === "image.tmdb.org") {
    event.respondWith(
      caches.open(IMG_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok || res.type === "opaque") {
          cache.put(req, res.clone());
          trimImages();
        }
        return res;
      }),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          caches.open(APP_CACHE).then((c) => c.put("./", res.clone()));
          return res;
        })
        .catch(() => caches.match("./")),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) caches.open(APP_CACHE).then((c) => c.put(req, res.clone()));
          return res;
        }),
    ),
  );
});

// Push vindo do worker (funciona com o app fechado).
self.addEventListener("push", (event) => {
  let data = { title: "CineSpin 🎬", body: "", tag: "cinespin", url: "./" };
  try {
    data = { ...data, ...event.data.json() };
  } catch {
    /* payload vazio */
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      renotify: true,
      icon: "icon-192.png",
      badge: "icon-192.png",
      vibrate: [80, 40, 80],
      data: { url: data.url },
    }),
  );
});

// Ao tocar numa notificação, abre/foca o app.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "./";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => "focus" in c);
      return open ? open.focus() : self.clients.openWindow(url);
    }),
  );
});
