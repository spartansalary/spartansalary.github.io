/* Spartan Salary · service worker: la app abre sin conexión y recibe notificaciones (Firebase, si está configurado). */
const VERSION = 'ss-v1.17.0';
const ARCHIVOS = ['./', 'index.html', 'config.js', 'motor.js', 'css/app.css', 'manifest.webmanifest',
  'js/tema.js', 'js/nucleo.js', 'js/fechas.js', 'js/empresas.js', 'js/efectos.js', 'js/entrada.js', 'js/inicio.js', 'js/dias.js', 'js/recibo.js', 'js/analisis.js', 'js/habilitar.js', 'js/cuenta.js', 'js/admin.js', 'js/planilla.js', 'js/mibono.js', 'js/bonos.js', 'js/app.js',
  'img/casco-neon.webp', 'img/emp-calfrac.webp', 'img/emp-calfrac-s.webp', 'img/emp-tenaris.webp', 'img/emp-tenaris-s.webp', 'icons/icon-192.png', 'icons/favicon-64.png', 'icons/badge-96.png',
  'img/av1.jpg', 'img/av2.jpg', 'img/av3.jpg', 'img/av4.jpg', 'img/av6.jpg', 'img/av7.jpg', 'img/av8.jpg', 'img/av9.jpg', 'img/av10.jpg', 'img/av11.jpg', 'img/av12.jpg'];
const PROPIOS = new Set(ARCHIVOS.map(a => new URL(a, self.location).href));

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Los archivos de la app salen de lo guardado con esta versión: una pestaña nueva abre al instante, sin esperar a la red.
// Al publicar una versión nueva cambia VERSION, el navegador la baja entera de fondo y la app se recarga sola (js/app.js).
// El resto: primero la red y, si no hay conexión, lo guardado. Se pide sin la caché del navegador (GitHub guarda los archivos 10 minutos y se veía la versión anterior)
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const red = () => fetch(new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })).then(r => { const c = r.clone(); caches.open(VERSION).then(k => k.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html')));
  e.respondWith(PROPIOS.has(u.origin + u.pathname + u.search) ? caches.open(VERSION).then(k => k.match(e.request.url)).then(r => r || red(), red) : red());
});

// ----- notificaciones (Firebase Cloud Messaging, mensajes "data") -----
self.addEventListener('push', e => {
  let d = {};
  try { const j = e.data ? e.data.json() : {}; d = j.data || j || {}; } catch (_) { d = { texto: e.data ? e.data.text() : '' }; }
  if (d.notification && !d.titulo) { d.titulo = d.notification.title; d.texto = d.notification.body; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Spartan Salary', {
    body: d.texto || '', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', vibrate: [200, 100, 200],
    tag: d.tag || ('ss-' + Date.now()), renotify: true, data: { ir: d.ir || '' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ir = (e.notification.data && e.notification.data.ir) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ('focus' in c) { c.postMessage({ ssIr: ir }); return c.focus(); } }
    return self.clients.openWindow('./' + (ir ? '#' + ir : ''));
  }));
});
