// Permite abrir la app sin conexión. vite.config.ts rellena la lista de archivos en cada compilación.
// Los datos (catálogo y ventas) no pasan por aquí: están en la base de datos del móvil.
const VERSION = '8a27176a478b';
const ARCHIVOS = ["apple-touch-icon.png","assets/Maestro-NKAvvVqu.js","assets/index-CMjoZWqv.css","assets/index-D2VZfqRR.js","assets/pdf-BnPRJEQ6.js","assets/pdf.worker.min-DgRcL-GR.js","assets/pdf.worker.min-yatZIOMy.mjs","assets/zxing_reader-CLNBINTx.wasm","icono-192.png","icono-512.png","manifest.webmanifest"];
// La portada va aquí dentro para que siempre corresponda a los archivos de esta misma versión.
const PORTADA = "<!doctype html>\n<html lang=\"es\">\n  <head>\n    <meta charset=\"UTF-8\" />\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\" />\n    <meta name=\"theme-color\" content=\"#1f3a5f\" />\n    <meta name=\"apple-mobile-web-app-capable\" content=\"yes\" />\n    <link rel=\"manifest\" href=\"./manifest.webmanifest\" />\n    <link rel=\"apple-touch-icon\" href=\"./apple-touch-icon.png\" />\n    <link rel=\"icon\" href=\"./icono-192.png\" />\n    <title>Feria · Caja y consulta</title>\n    <script type=\"module\" crossorigin src=\"./assets/index-D2VZfqRR.js\"></script>\n    <link rel=\"stylesheet\" crossorigin href=\"./assets/index-CMjoZWqv.css\">\n  </head>\n  <body>\n    <div id=\"root\"></div>\n  </body>\n</html>\n";
const PREFIJO = 'feria-libros-'; // otras apps comparten esta dirección: solo se tocan las copias propias
const CACHE = PREFIJO + VERSION;

// Guarda lo que falte. Se repite en cada apertura con red por si otra app ha vaciado las copias.
async function completar() {
  const c = await caches.open(CACHE);
  const hay = new Set((await c.keys()).map((r) => r.url));
  const faltan = ARCHIVOS.map((a) => new URL(a, self.registration.scope).href).filter((a) => !hay.has(a));
  const fallos = (await Promise.all(faltan.map(async (a) => {
    const r = await fetch(a, { cache: 'reload' });
    // Algunos servidores contestan con una página en vez de un error cuando el archivo ya no existe.
    if (!r.ok || (r.headers.get('content-type') ?? '').includes('text/html')) return a;
    await c.put(a, r);
  }))).filter(Boolean);
  if (fallos.length) throw new Error('No se pudo guardar ' + fallos.join(', '));
}

// Solo se activa cuando tiene todos sus archivos; desde ese momento, sin red se abre la versión nueva.
self.addEventListener('install', (e) => e.waitUntil(completar().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIJO) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') {
    // Primero la red, para recibir las versiones nuevas; con mala cobertura, la copia guardada a los 3 segundos.
    e.respondWith((async () => {
      const copia = () => new Response(PORTADA, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      const red = fetch(e.request.url, { cache: 'no-cache' });
      const plazo = new Promise((r) => setTimeout(r, 3000));
      try {
        const r = await Promise.race([red, plazo]);
        if (r?.ok) { e.waitUntil(completar().catch(() => {})); return r; }
        red.catch(() => {});
        return copia();
      } catch {
        return copia();
      }
    })());
    return;
  }
  // El resto de archivos llevan la versión en el nombre: la copia guardada siempre vale.
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r ?? fetch(e.request)));
});
