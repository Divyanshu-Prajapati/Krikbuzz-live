const cacheName = 'krikbuzz-__VERSION__',
  files = __FILES__
self.addEventListener('install', (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(files))
      .then(() => self.skipWaiting())
  )
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('krikbuzz-') && k !== cacheName)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  )
)
// Only cache the generated public shell. Never intercept APIs, credentials or writes.
self.addEventListener('fetch', (event) => {
  const req = event.request,
    url = new URL(req.url)
  if (
    req.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api') ||
    req.headers.has('Authorization')
  )
    return
  if (req.mode === 'navigate') event.respondWith(fetch(req).catch(() => caches.match('/')))
  else if (files.includes(url.pathname))
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)))
})
self.addEventListener('push', (event) => {
  const { matchId, seq, body } = event.data.json(),
    tag = matchId + '-' + seq
  event.waitUntil(
    (async () => {
      const cache = await caches.open('wicket-tags'),
        key = '/wicket/' + encodeURIComponent(matchId)
      const last = await cache.match(key)
      if (last && Number(await last.text()) >= seq) return
      await self.registration.showNotification('Wicket! · Krikbuzz Live', {
        body,
        icon: '/icon-192.png',
        tag,
        data: '/matches/' + encodeURIComponent(matchId) + '/live',
      })
      await cache.put(key, new Response(String(seq)))
    })()
  )
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.openWindow(e.notification.data))
})
