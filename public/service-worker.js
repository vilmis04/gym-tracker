// Keeps Vite's files (/build/assets/…) on the device, so the app opens
// without downloading its code again (E10-T06, docs/architecture.md →
// Installed app). Everything else goes to the network untouched: pages,
// Inertia's responses and /actions/… hold personal data and must be current.
//
// These files' names carry a hash of their content, so a kept one is never
// out of date, whichever version of this worker serves it. The page registers
// it as /service-worker.js?version=<build>: a deploy starts a new worker with
// an empty cache. That one waits until the pages of the old one are closed
// (no skipWaiting), which may still need files the server no longer has.

const ASSETS_PATH = "/build/assets/";
const CACHE_PREFIX = "built-assets-";
const CACHE_NAME =
  CACHE_PREFIX + new URL(self.location.href).searchParams.get("version");

self.addEventListener("activate", (event) => {
  event.waitUntil(deleteOldCaches());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (
    request.method !== "GET" ||
    origin !== self.location.origin ||
    !pathname.startsWith(ASSETS_PATH)
  ) {
    return;
  }
  event.respondWith(answerFromCache(event));
});

const deleteOldCaches = async () => {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)),
  );
};

const answerFromCache = async (event) => {
  const { request } = event;
  const kept = await findKept(request);
  if (kept !== undefined) return kept;

  const response = await fetch(request);
  if (response.ok) event.waitUntil(keep(request, response.clone()));
  return response;
};

// Without storage (full, or turned off) the app works as without a worker.
const findKept = async (request) => {
  try {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(request, { ignoreVary: true });
  } catch {
    return undefined;
  }
};

const keep = async (request, response) => {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response);
  } catch {
    // The next visit tries again.
  }
};
