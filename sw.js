/* Spartan Salary · service worker: la app abre sin conexión y recibe notificaciones (Firebase, si está configurado). */
const VERSION = 'ss-v1.10.0';
const ARCHIVOS = ['./', 'index.html', 'config.js', 'motor.js', 'css/app.css', 'manifest.webmanifest',
  'js/tema.js', 'js/nucleo.js', 'js/efectos.js', 'js/entrada.js', 'js/inicio.js', 'js/dias.js', 'js/recibo.js', 'js/analisis.js', 'js/cuenta.js', 'js/admin.js', 'js/planilla.js', 'js/mibono.js', 'js/bonos.js', 'js/app.js',
  'img/casco.webp', 'img/casco-rojo.webp', 'icons/icon-192.png', 'icons/favicon-64.png', 'icons/badge-96.png',
  'img/av1.jpg', 'img/av2.jpg', 'img/av3.jpg', 'img/av4.jpg', 'img/av6.jpg', 'img/av7.jpg', 'img/av8.jpg', 'img/av9.jpg', 'img/av10.jpg', 'img/av11.jpg', 'img/av12.jpg'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// la web: primero la red (para tener siempre la última versión), si no hay conexión, lo guardado.
// Se pide sin la caché del navegador (GitHub guarda los archivos 10 minutos y se veía la versión anterior)
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })).then(r => { const c = r.clone(); caches.open(VERSION).then(k => k.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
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
