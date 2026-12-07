// Guarda la app en el celular para que abra rápido y aunque falle la señal.
// Los votos siempre van por internet: nunca se guardan aquí.
const CACHE = 'votaciones-v2';
const ARCHIVOS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './badge-96.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Primero internet (para recibir mejoras); si no hay señal, la copia guardada.
  e.respondWith(
    fetch(e.request).then(r => {
      const copia = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copia));
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});

// Aviso de votación nueva (lo envía el servidor por Firebase). Siempre se muestra una notificación.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) {}
  const datos = d.data || d;
  e.waitUntil(Promise.all([
    self.registration.showNotification(datos.titulo || 'Votaciones del Sindicato', {
      body: datos.cuerpo || 'Hay una votación nueva.',
      icon: 'icon-192.png',
      badge: 'badge-96.png',
      tag: 'votacion-nueva',
      renotify: true,
      data: { url: datos.url || './' }
    }),
    // Si la app está abierta, que recargue la lista.
    self.clients.matchAll({ type: 'window' }).then(ws => ws.forEach(w => w.postMessage('votacion-nueva')))
  ]));
});

// Al tocar el aviso: abre la app (o la trae al frente si ya estaba abierta).
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const abierta = ws.find(w => w.url.startsWith(self.registration.scope));
    if (abierta) { abierta.postMessage('votacion-nueva'); return abierta.focus(); }
    return self.clients.openWindow(url);
  }));
});
