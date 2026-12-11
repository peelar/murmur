declare const self: ServiceWorkerGlobalScope;

declare const MURMUR_CACHE: string;

declare const MURMUR_PRECACHE: readonly string[];

const precache = MURMUR_PRECACHE;

const pages = new Set(["/", "/legacy.html"]);

const precached = new Set(precache);

// @effect-diagnostics-next-line asyncFunction:off -- Service worker lifecycle and fetch handlers take native promises; the worker ships without an Effect runtime.
const install = async () => {
  const cache = await caches.open(MURMUR_CACHE);

  await cache.addAll(
    precache.map((url) => new Request(url, { cache: "reload" }))
  );
  await self.skipWaiting();
};

// @effect-diagnostics-next-line asyncFunction:off -- Service worker lifecycle and fetch handlers take native promises; the worker ships without an Effect runtime.
const activate = async () => {
  const keys = await caches.keys();
  const stale = keys.filter((key) => key !== MURMUR_CACHE);

  await Promise.all(
    // @effect-diagnostics-next-line asyncFunction:off -- Cache Storage deletes are native promises.
    stale.map(async (key) => await caches.delete(key))
  );
  await self.clients.claim();
};

// @effect-diagnostics-next-line asyncFunction:off -- Service worker lifecycle and fetch handlers take native promises; the worker ships without an Effect runtime.
const networkFirst = async (request: Request, key: string) => {
  const cache = await caches.open(MURMUR_CACHE);

  try {
    // @effect-diagnostics-next-line globalFetch:off -- The worker forwards the page's own request to the network unchanged.
    const response = await fetch(request);

    if (response.ok && !response.redirected) {
      await cache.put(key, response.clone());
    }

    return response;
  } catch (error) {
    const cached = await cache.match(key);

    if (cached === undefined) {
      throw error;
    }

    return cached;
  }
};

// @effect-diagnostics-next-line asyncFunction:off -- Service worker lifecycle and fetch handlers take native promises; the worker ships without an Effect runtime.
const cacheFirst = async (request: Request) => {
  const cache = await caches.open(MURMUR_CACHE);

  const cached = await cache.match(request);

  if (cached !== undefined) {
    return cached;
  }

  // @effect-diagnostics-next-line globalFetch:off -- The worker forwards the page's own request to the network unchanged.
  return await fetch(request);
};

self.addEventListener("install", (event) => {
  event.waitUntil(install());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(activate());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    request.headers.has("range")
  ) {
    return;
  }

  if (pages.has(url.pathname)) {
    event.respondWith(networkFirst(request, url.pathname));
  } else if (precached.has(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});
