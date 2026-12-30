// Service worker. O vite.config.ts põe VERSION e FILES na frente e publica como /sw.js.
/* global VERSION, FILES */
const CACHE = `blunder-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  // Sem skipWaiting: a versão nova assume quando a última aba da antiga fecha. Até lá, quem está
  // com a página aberta continua achando os arquivos dela aqui, mesmo que o servidor já não tenha.
  // Ninguém fica preso na antiga, porque abrir ou recarregar vai primeiro à rede.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('blunder-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function page(request) {
  try {
    const response = await fetch(request);
    if (response.status < 500) return response;
  } catch {
    // sem rede: segue para a cópia
  }
  return (await caches.open(CACHE)).match('/');
}

async function file(request) {
  // Depois da nossa, vale a de uma versão que já baixou e ainda espera a vez.
  const own = await (await caches.open(CACHE)).match(request);
  return own ?? (await caches.match(request)) ?? fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== location.origin || pathname.startsWith('/api')) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : file(request));
});
