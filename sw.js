/* Unplugged service worker: keeps the app working offline.
   Network first: when online you always get the newest version (no need to bump
   anything when you ship), and when offline or on a slow connection the cached
   copy is used. A page and its files always come from the same place (see
   below). CACHE only needs changing to clear out files that were removed. */
var CACHE = "unplugged-v32";
var CORE = [
  "./",
  "index.html",
  "app.css",
  "manifest.json",
  "js/prelock.js",
  "js/main.js",
  "js/core/dates.js",
  "js/core/i18n.js",
  "js/lang/keys.js",
  "js/lang/he.js",
  "js/lang/es.js",
  "js/lang/zh.js",
  "js/lang/hi.js",
  "js/lang/ar.js",
  "js/lang/fr.js",
  "js/lang/pt.js",
  "js/lang/ru.js",
  "js/lang/bn.js",
  "js/core/content.js",
  "js/core/model.js",
  "js/core/stats.js",
  "js/core/pack.js",
  "js/core/qr.js",
  "js/core/challenges.js",
  "js/core/store.js",
  "js/ui/base.js",
  "js/ui/theme.js",
  "js/ui/native.js",
  "js/ui/lists.js",
  "js/ui/tracker.js",
  "js/ui/recovery.js",
  "js/ui/challenges.js",
  "js/ui/statsview.js",
  "js/ui/mood.js",
  "js/ui/plans.js",
  "js/ui/insights.js",
  "js/ui/pledge.js",
  "js/ui/help.js",
  "js/ui/share.js",
  "js/ui/settings.js",
  "js/ui/notify.js",
  "js/ui/lock.js",
  "js/ui/backup.js",
  "js/ui/widget.js",
  "assets/fonts/bricolage-grotesque-latin-wght-normal.woff2",
  "assets/fonts/bricolage-grotesque-latin-ext-wght-normal.woff2",
  "assets/images/favicon.svg",
  "assets/images/icon.svg",
  "assets/images/icon-maskable.svg",
  "assets/images/apple-touch-icon.png",
  "assets/images/icon-192.png",
  "assets/images/icon-512.png",
  "assets/images/icon-maskable-512.png"
];
var WAIT = 3000;

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(function (c) {
        /* one by one, so a single missing file can't break the install */
        return Promise.all(
          CORE.map(function (u) {
            return c.add(new Request(u, { cache: "reload" })).catch(function () {});
          })
        );
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (k) {
              return k !== CACHE;
            })
            .map(function (k) {
              return caches.delete(k);
            })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

/* Each open page gets all of its files from one place. If the page itself came
   from the network, its scripts and styles do too (falling back to the cache only
   when the network fails), so a slow connection can't mix new and old files. If
   the page came from the cache, the rest of its files come from the cache as well. */
var fromCache = new Map();
function remember(clientId, cached) {
  if (!clientId) return;
  fromCache.set(clientId, cached);
  if (fromCache.size > 50) fromCache.delete(fromCache.keys().next().value);
}

function fetchAndStore(cache, req) {
  return fetch(req, { cache: "no-cache" }).then(function (res) {
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  });
}

/* the page: network first, but after WAIT ms on a slow connection use the cached copy */
function page(req, clientId) {
  return caches.open(CACHE).then(function (cache) {
    var cached = function () {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || cache.match("index.html");
      });
    };
    return new Promise(function (resolve) {
      var done = false;
      function finish(r, fromC) {
        if (done || !r) return false;
        done = true;
        remember(clientId, fromC);
        resolve(r);
        return true;
      }
      var t = setTimeout(function () {
        cached().then(function (hit) {
          finish(hit, true);
        });
      }, WAIT);
      fetchAndStore(cache, req).then(
        function (res) {
          clearTimeout(t);
          if (res.ok) return finish(res, false);
          /* a server error: the cached copy is better, if there is one */
          cached().then(function (hit) {
            if (!finish(hit, true)) finish(res, false);
          });
        },
        function () {
          clearTimeout(t);
          cached().then(function (hit) {
            if (!finish(hit, true) && !done) {
              done = true;
              resolve(Response.error());
            }
          });
        }
      );
    });
  });
}

/* a file the page asks for */
function file(req, clientId) {
  return caches.open(CACHE).then(function (cache) {
    var cached = function () {
      return cache.match(req, { ignoreSearch: true });
    };
    if (fromCache.get(clientId)) {
      return cached().then(function (hit) {
        return hit || fetchAndStore(cache, req);
      });
    }
    return fetchAndStore(cache, req).then(
      function (res) {
        if (res.ok) return res;
        return cached().then(function (hit) {
          return hit || res;
        });
      },
      function () {
        return cached().then(function (hit) {
          return hit || Response.error();
        });
      }
    );
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") e.respondWith(page(req, e.resultingClientId));
  else e.respondWith(file(req, e.clientId));
});
