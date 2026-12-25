/* TradeVault service worker — network-first for app shell, cache-first for images */
const CACHE = 'tv-cache-v133';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
    e.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (e) => {
    const url = new URL(e.request.url);
    if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
    if (url.pathname.startsWith('/Images/')) {
        e.respondWith((async () => {
            const cache = await caches.open(CACHE);
            const cached = await cache.match(e.request);
            if (cached) return cached;
            try {
                const fresh = await fetch(e.request);
                if (fresh && fresh.status === 200 && fresh.type === 'basic') {
                    cache.put(e.request, fresh.clone());
                }
                return fresh;
            } catch (err) {
                return Response.error();
            }
        })());
        return;
    }
    e.respondWith((async () => {
        try {
            const req = e.request.mode === 'navigate'
                ? e.request
                : new Request(e.request, { cache: 'no-cache' });
            const fresh = await fetch(req);          // always revalidate on network first
            if (fresh && fresh.status === 200 && fresh.type === 'basic') {
                const cache = await caches.open(CACHE);
                cache.put(e.request, fresh.clone());
            }
            return fresh;
        } catch (err) {
            const cached = await caches.match(e.request);  // offline fallback only
            if (cached) return cached;
            if (e.request.mode === 'navigate') return caches.match('index.html');
            return Response.error();
        }
    })());
});
