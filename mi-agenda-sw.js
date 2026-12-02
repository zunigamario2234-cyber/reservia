// Service worker mínimo — existe solo para que mi-agenda.html cumpla el
// criterio de instalabilidad de PWA (service worker registrado, con un
// listener de "fetch"). A propósito NO cachea absolutamente nada: ni la
// página, ni las llamadas a Supabase (login, mi_agenda_citas, comisiones,
// etc.). Cachear cualquiera de esas respuestas mostraría datos viejos de
// la agenda en vez de los reales — el listener de "fetch" de abajo deja
// pasar todo directo a la red, sin cache.match() ni cache.put() en ningún
// lado. No hay soporte offline: sin red, la página simplemente no carga,
// igual que antes de agregar el service worker.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // No-op intencional: no se llama a event.respondWith(), así que el
  // navegador maneja cada request exactamente como si no hubiera service
  // worker (siempre red, nunca caché).
});

// ── Avisos push (reserva nueva, cancelada o modificada) ──────────────────
// Los manda la edge function push-reserva al celular del profesional que
// activó los avisos en Mi Agenda. Si Mi Agenda está abierta y a la vista,
// igual se muestra: el profesional puede estar en otra pestaña del día.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) {}
  event.waitUntil(self.registration.showNotification(d.title || 'Mi Agenda', {
    body: d.body || '',
    icon: d.icon || '/mi-agenda-icon-192.png',
    badge: '/mi-agenda-icon-192.png',
    image: d.image || undefined,
    timestamp: Date.now(),
    actions: [{ action: 'abrir', title: 'Ver agenda' }],
    tag: d.tag || 'mi-agenda',
    renotify: true,
    data: { url: d.url || '/mi-agenda.html' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/mi-agenda.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) { if (c.url.indexOf('/mi-agenda.html') !== -1 && 'focus' in c) return c.focus(); }
      return self.clients.openWindow(url);
    })
  );
});
