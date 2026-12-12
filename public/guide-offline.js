// Public static shell only. Organizer APIs, attendee analytics and API projections never enter this cache.
const SHELL = 'eventproof-public-shell-v1';
const shellKey = '/index.html';
const staticPath = (path) =>
  path === '/mark.svg' || /^\/assets\/[a-zA-Z0-9._-]+\.(?:css|js|woff2?)$/.test(path);

async function saveShell(response) {
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return;
  const html = await response.clone().text();
  const sources = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)]
    .map((match) => match[1])
    .filter(staticPath);
  if (!sources.some((path) => path.endsWith('.js'))) return;
  const cache = await caches.open(SHELL);
  // Commit the HTML only once the files it references have been saved.
  await Promise.all(
    [...new Set(['/mark.svg', ...sources])].map(async (path) => {
      if (!(await cache.match(path))) await cache.add(path);
    }),
  );
  await cache.put(shellKey, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    fetch(shellKey, { cache: 'reload' })
      .then(saveShell)
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' && /^\/guide\/[a-f0-9-]+\/?$/i.test(url.pathname)) {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) event.waitUntil(saveShell(response.clone()).catch(() => {}));
          return response;
        } catch (error) {
          const saved = await (await caches.open(SHELL)).match(shellKey);
          if (saved) return saved;
          throw error;
        }
      })(),
    );
  } else if (staticPath(url.pathname) && !url.search) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL);
        const saved = await cache.match(request);
        if (saved) return saved;
        const response = await fetch(request);
        if (response.ok) event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
        return response;
      })(),
    );
  }
});
