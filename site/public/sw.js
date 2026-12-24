// Lets the tracker open with no signal: the page's own files are kept on
// the device and used when the network fails. Always tries the network
// first, so a new version shows up as soon as you're online. Personal
// data isn't cached here (the page keeps its own last copy).
const CACHE = "trackr-v11";
// Every file these pages load (e2e/offline.spec.js checks), else it's missing offline.
const SHELL = ["/", "/opportunities", "/how-it-works", "/faq", "/signup", "/styles.css", "/nav.js", "/carry.js", "/vt.js", "/signup.js", "/icon.svg", "/favicon.svg", "/favicon.ico", "/fonts/mona-sans.woff2", "/skyline.js", "/sky/city.webp", "/sky/city-phone.webp", "/sky/horizon.webp", "/manifest.webmanifest"];

// The snowy pictures (1 December to 6 January) aren't fetched ahead: they're kept as they're seen.
const WINTER = "/sky/winter/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(async (cache) => {
        await cache.addAll(SHELL);
        // The app's scripts and styles that the front page loads (their names change each build).
        const page = await (await cache.match("/")).text();
        const assets = [...new Set(page.match(/\/assets\/[\w.-]+/g) ?? [])];
        await cache.addAll(assets);
      })
      .then(() => self.skipWaiting()),
  );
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
        // The app's own scripts (/assets/, named by their contents) are kept as they load.
        // A page opened with a ?ref= or utm_source has that label in its links:
        // it isn't kept, so a later visit offline doesn't carry someone else's label.
        const labelled = url.searchParams.has("ref") || url.searchParams.has("utm_source");
        if (res.ok && !labelled && (SHELL.includes(url.pathname) || url.pathname.startsWith("/assets/") || url.pathname.startsWith(WINTER))) {
          const copy = res.clone();
          caches.open(CACHE).then(async (cache) => {
            await cache.put(url.pathname, copy.clone());
            // A new front page: drop the scripts of earlier builds it no longer loads.
            if (url.pathname === "/") {
              const used = new Set((await copy.text()).match(/\/assets\/[\w.-]+/g) ?? []);
              for (const req of await cache.keys()) {
                const path = new URL(req.url).pathname;
                if (path.startsWith("/assets/") && !used.has(path)) await cache.delete(req);
              }
            }
          });
        }
        return res;
      })
      // Offline: the kept copy. A page that wasn't kept opens the front page;
      // a file that wasn't kept fails as it would, rather than getting the
      // front page's HTML (a script or image can't use it). A snowy picture
      // that wasn't kept falls back to the same one without the snow.
      .catch(() => caches.match(url.pathname).then((hit) => hit ?? caches.match(url.pathname.replace(WINTER, "/sky/"))).then((hit) => hit ?? (event.request.mode === "navigate" ? caches.match("/") : Response.error()))),
  );
});
