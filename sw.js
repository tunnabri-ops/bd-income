/* BD INCOME service worker. Bump CACHE_VERSION on every release so users
   never get stuck on an old cached version. */
var CACHE_VERSION = 'bd-income-v50';
var CORE_FILES = ['./', 'index.html', 'styles.css', 'config.js', 'core.js', 'app.js',
  'logo-192.png', 'logo-512.png', 'favicon.png', 'manifest.webmanifest'];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE_VERSION).then(function (cache) {
    // Cache each file independently: one missing file must not kill
    // the whole service worker (and push with it).
    return Promise.all(CORE_FILES.map(function (f) {
      return cache.add(f).catch(function () { /* skip missing file */ });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE_VERSION; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);
  // Never cache API / auth traffic.
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  var isCode = /\.(html|css|js)$/.test(url.pathname) || url.pathname.endsWith('/');
  event.respondWith(
    fetch(event.request, isCode ? { cache: 'no-cache' } : undefined).then(function (res) {
      // Only cache successful static assets — never the APK
      // download or error responses.
      var isStatic = /\.(html|css|js|png|webmanifest)$/.test(url.pathname) ||
        url.pathname.endsWith('/');
      if (res.ok && isStatic) {
        var copy = res.clone();
        caches.open(CACHE_VERSION).then(function (cache) {
          cache.put(event.request, copy);
        });
      }
      return res;
    }).catch(function () {
      return caches.match(event.request).then(function (cached) {
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          return caches.match('index.html');
        }
        return new Response('', { status: 504 });
      });
    })
  );
});

/* ---------------- Web Push (v8) ----------------
   Admin broadcasts arrive here for users who installed the PWA or
   enabled notifications on the site (Android Chrome). This does
   not run inside the WebView APK — APK push needs Firebase FCM. */
self.addEventListener('push', function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {
    try { data = { body: event.data ? event.data.text() : '' }; } catch (e2) { data = {}; }
  }
  var title = data.title || 'BD INCOME';
  var options = {
    body: data.body || 'You have a new notification.',
    icon: 'logo-192.png',
    badge: 'logo-192.png',
    tag: data.tag || 'bd-income',
    data: { url: data.url || 'https://amar-jersey.com/' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) ||
    'https://amar-jersey.com/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (list) {
        for (var i = 0; i < list.length; i++) {
          if (list[i].url.indexOf(self.location.origin) === 0 && 'focus' in list[i]) {
            var client = list[i];
            if (client.navigate && client.url !== target) {
              return client.navigate(target).then(function () {
                return client.focus();
              }).catch(function () { return client.focus(); });
            }
            return client.focus();
          }
        }
        if (clients.openWindow) return clients.openWindow(target);
      })
  );
});
