const CACHE = 'max-ia-owner-v3';
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(['./','./manifest.webmanifest','./icon.svg','./logo-max-ia.webp','./icon-192.png','./icon-512.png','./icon-512-maskable.png','./apple-touch-icon.png','./favicon.ico']))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', event => { const url = new URL(event.request.url); if (event.request.method !== 'GET' || url.pathname.startsWith('/api/')) return; event.respondWith(fetch(event.request).catch(() => caches.match(event.request).then(hit => hit || caches.match('./')))); });
