const CACHE = 'sanctum-v23';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache-first: the gym has no signal. Refresh the copy in the background when online.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(hit => {
      const net = fetch(e.request)
        .then(res => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => hit || caches.match('./index.html'));
      return hit || net;
    })
  );
});

// ---- Rest alerts. The Worker sends an empty push when rest ends; the text was saved
// by the app in its own database just before. Safari needs a notification on every push.
function noticeText() {
  return new Promise(resolve => {
    let open;
    try { open = indexedDB.open('sanctum'); } catch (e) { resolve(null); return; }
    // never create the app's database from here
    open.onupgradeneeded = () => { try { open.transaction.abort(); } catch (e) {} };
    open.onerror = () => resolve(null);
    open.onsuccess = () => {
      try {
        const r = open.result.transaction('meta').objectStore('meta').get('pendingNotice');
        r.onsuccess = () => resolve(r.result || null);
        r.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    };
  });
}
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let title = 'Rest over', body = 'Time for the next set.';
    const n = await noticeText();
    if (n) { title = n.title || title; body = n.body || body; }
    if (e.data) { try { const j = e.data.json(); title = j.title || title; body = j.body || body; } catch (err) {} }
    await self.registration.showNotification(title, { body, tag: 'sanctum-rest', renotify: true, icon: 'icon-192.png', badge: 'icon-192.png' });
  })());
});

// Tapping a rest alert brings the app back to the front.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) { if ('focus' in c) return c.focus(); }
      return self.clients.openWindow('./index.html');
    })
  );
});
