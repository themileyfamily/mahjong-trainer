/* Offline helper for the Mahjong Trainer page. It keeps a copy of the page and its icons so the game opens and plays
   with no connection. When online it always fetches the page fresh (so a reload shows the newest build) and updates
   the copy; offline, or when the network takes longer than 4 seconds, it serves the copy.
   It only handles requests inside its own folder, and only touches caches whose names start with mjt-, because other
   games share this web address. */
'use strict';
const CACHE = 'mjt-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
const WAIT = 4000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => null))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.indexOf('mjt-') === 0 && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// the page is stored under its folder address, so index.html, the folder and any ?query all share one copy
function keyFor(req) {
  const u = new URL(req.url);
  u.search = ''; u.hash = '';
  if (req.mode === 'navigate' || /\/index\.html$/.test(u.pathname)) u.pathname = u.pathname.replace(/index\.html$/, '');
  return u.href;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || url.pathname.indexOf(scope.pathname) !== 0) return;
  const key = keyFor(req);
  e.respondWith(new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done && r) { done = true; resolve(r); } };
    const fromCache = () => caches.match(key);
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => null);
      }
      finish(res);
    }).catch(() => fromCache().then((r) => finish(r || Response.error())));
    // a slow network: show the stored copy after WAIT, if there is one, and let the fetch still refresh it
    setTimeout(() => { if (!done) fromCache().then((r) => { if (r) finish(r); }); }, WAIT);
  }));
});
