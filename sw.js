const CACHE_NAME = "sk-computer-v6";
const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./admin.html",
  "./privacy-policy.html",
  "./terms.html",
  "./manifest.json",
  "./qrcode.min.js",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(SHELL_ASSETS.map(url => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // फक्त स्वतःच्या डोमेनवरील स्टॅटिक वेब फाइल्ससाठी कॅश; Firebase / Google / Worker APIs थेट नेटवर्कवरून
  if (url.origin !== self.location.origin) return;
  if (/\.(rules|json)$/i.test(url.pathname) && !url.pathname.endsWith("/manifest.json")) return;
  if (url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then(cached => {
          if (cached) return cached;
          if (req.mode === "navigate") return caches.match("./index.html");
          return Response.error();
        })
      )
  );
});
