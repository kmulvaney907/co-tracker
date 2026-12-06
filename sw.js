/* Offline support.
   When you change ANY file, bump VERSION (and BUILD in app.js) so phones pick up the update. */
var VERSION = "callout-v14";
var TIMEOUT_MS = 3000;   // wait this long for the network before using the saved copy
var FILES = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "roster.js",
  "manifest.webmanifest",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(VERSION)
      .then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: "reload" }); })); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* Network first, so updates show on the first launch when online.
   If the network fails or takes longer than TIMEOUT_MS, use the saved copy. */
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(function (cache) {
      // Page loads must be fetched as-is (no options), or Safari can fail them.
      var network = (req.mode === "navigate" ? fetch(req) : fetch(new Request(req.url, { cache: "no-cache" }))).then(function (res) {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      });
      var fromCache = function () {
        return cache.match(req, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          if (req.mode === "navigate") return cache.match("./");
          return undefined;
        });
      };
      return new Promise(function (resolve) {
        var done = false;
        var timer = setTimeout(function () {
          fromCache().then(function (hit) { if (hit && !done) { done = true; resolve(hit); } });
        }, TIMEOUT_MS);
        network.then(function (res) {
          if (done) return;
          done = true; clearTimeout(timer); resolve(res);
        }, function () {
          clearTimeout(timer);
          fromCache().then(function (hit) {
            if (done) return;
            done = true;
            if (hit) resolve(hit);
            else network.catch(function () {}).then(function () { resolve(Response.error()); });
          });
        });
      });
    })
  );
});
