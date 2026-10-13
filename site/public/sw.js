// Lets the tracker open with no signal: the page's own files are kept on
// the device and used when the network fails. Always tries the network
// first, so a new version shows up as soon as you're online. Personal
// data isn't cached here (the page keeps its own last copy).
const CACHE = "trackr-v6";
const SHELL = ["/", "/index.html", "/opportunities", "/how-it-works", "/faq", "/signup", "/styles.css", "/app.js", "/nav.js", "/signup.js", "/icon.svg", "/fonts/schibsted-grotesk.woff2", "/fonts/newsreader.woff2", "/fonts/newsreader-italic.woff2", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok && SHELL.includes(url.pathname)) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(url.pathname, copy));
        }
        return res;
      })
      .catch(() => caches.match(url.pathname === "/" ? "/" : url.pathname).then((hit) => hit ?? caches.match("/"))),
  );
});
