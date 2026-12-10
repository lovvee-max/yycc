/* ============================================================
   Service Worker
   第一次访问把模型和站点资源存下来，之后每次打开直接读本地，
   不用再重新下载、重新装配。
   ============================================================ */

var VERSION = "v2";
var CACHE_SITE = "bday-site-" + VERSION;
var CACHE_MEDIA = "bday-media-" + VERSION;

/* 站点自己的资源：小，安装时就装好 */
var SITE_FILES = [
  "./",
  "./index.html",
  "./assets/style.css",
  "./assets/px-core.js",
  "./assets/px-shapes.js",
  "./assets/px-gift3d.js",
  "./assets/px-audio.js",
  "./assets/px-gesture.js",
  "./assets/px-main.js",
  "./galaxy/index.html"
];

/* 模型和 wasm：大（约 19MB），后台慢慢装，不挡安装 */
var MEDIA_FILES = [
  "./mediapipe/hand_landmarker.task",
  "./mediapipe/wasm/vision_wasm_internal.js",
  "./mediapipe/wasm/vision_wasm_internal.wasm"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE_SITE).then(function (cache) {
      // 一个一个来，哪个失败都不影响别的
      return Promise.all(SITE_FILES.map(function (url) {
        return cache.add(new Request(url, { cache: "reload" })).catch(function () {});
      }));
    }).then(function () {
      self.skipWaiting();
      // 模型后台装，装完这一轮就是永久缓存了
      return caches.open(CACHE_MEDIA).then(function (cache) {
        return MEDIA_FILES.reduce(function (chain, url) {
          return chain.then(function () {
            return cache.match(url).then(function (hit) {
              if (hit) return null;
              return cache.add(new Request(url, { cache: "reload" })).catch(function () {});
            });
          });
        }, Promise.resolve());
      });
    }).catch(function () {
      self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE_SITE && k !== CACHE_MEDIA) return caches.delete(k);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 页面本身：先走网络，拿不到再用缓存（保证更新能生效）
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE_SITE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match("./index.html");
        });
      })
    );
    return;
  }

  // 其他资源：缓存优先，没有再去拿，拿到就存起来
  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === "basic") {
          var copy = res.clone();
          var bucket = /\/mediapipe\//.test(url.pathname) ? CACHE_MEDIA : CACHE_SITE;
          caches.open(bucket).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match("./index.html");
      });
    })
  );
});