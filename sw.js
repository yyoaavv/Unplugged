/* Unplugged service worker: keeps the app working offline.
   Network first: when online you always get the newest version (no need to bump
   anything when you ship), and when offline or on a slow connection the cached
   copy is used. CACHE only needs changing to clear out files that were removed. */
var CACHE = "unplugged-v30";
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
  "js/core/store.js",
  "js/ui/base.js",
  "js/ui/theme.js",
  "js/ui/native.js",
  "js/ui/lists.js",
  "js/ui/tracker.js",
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

function networkFirst(req, fallbackUrl) {
  return caches.open(CACHE).then(function (cache) {
    var net = fetch(req, { cache: "no-cache" }).then(function (res) {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    });
    var cached = function () {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || (fallbackUrl ? cache.match(fallbackUrl) : undefined);
      });
    };
    return new Promise(function (resolve) {
      var done = false;
      function finish(r) {
        if (!done && r) {
          done = true;
          resolve(r);
        }
      }
      /* slow network: use the cached copy, and let the download finish in the background */
      var t = setTimeout(function () {
        cached().then(finish);
      }, WAIT);
      net.then(
        function (res) {
          clearTimeout(t);
          finish(res);
        },
        function () {
          clearTimeout(t);
          cached().then(function (hit) {
            if (hit) finish(hit);
            else {
              done = true;
              resolve(Response.error());
            }
          });
        }
      );
    });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(networkFirst(req, req.mode === "navigate" ? "index.html" : null));
});
