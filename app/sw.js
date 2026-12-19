
const CACHE_NAME = "maritime-tracker-v3";

const APP_FILES = [
    "./index.html",
    "./style.css",
    "./app.js",
    "./manifest.json",
    "./maritime-header-art(1).png"
];

// INSTALL
self.addEventListener("install", event => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(CACHE_NAME);

            await cache.addAll(APP_FILES);

            await self.skipWaiting();
        })()
    );
});

// ACTIVATE
self.addEventListener("activate", event => {
    event.waitUntil(
        (async () => {
            const keys = await caches.keys();

            await Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            );

            await self.clients.claim();
        })()
    );
});

// FETCH
self.addEventListener("fetch", event => {

    if (event.request.method !== "GET") return;

    const requestURL = new URL(event.request.url);

    // SAME-ORIGIN REQUESTS ONLY
    if (requestURL.origin !== self.location.origin) return;

    event.respondWith(
        (async () => {

            try {
                const cached = await caches.match(event.request);

                if (cached) {
                    return cached;
                }

                const response = await fetch(event.request);

                if (response && response.ok) {
                    const cache = await caches.open(CACHE_NAME);

                    event.waitUntil(
                        cache.put(event.request, response.clone())
                    );
                }

                return response;

            } catch (error) {

                if (event.request.mode === "navigate") {
                    const offlinePage = new URL(
                        "./index.html",
                        self.registration.scope
                    ).href;

                    const cachedPage = await caches.match(offlinePage);

                    if (cachedPage) {
                        return cachedPage;
                    }
                }

                return new Response(
                    "Offline resource unavailable",
                    {
                        status: 503,
                        headers: {
                            "Content-Type": "text/plain"
                        }
                    }
                );
            }
        })()
    );
});
