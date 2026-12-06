const CACHE_NAME = "faraid-app-v1.0.0.9.4";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./exam.html",
  "./privacy.html",
  "./delete-account.html",
  "./manifest.json",
  "./css/style.css",
  "./css/b15.css",
  "./css/fonts.css",
  "./js/supabase.min.js",
  "./js/supabase-client.js",
  "./js/student.js",
  "./js/script.js",
  "./js/progress.js",
  "./js/exam-data.js",
  "./images/cover.png",
  "./images/icon-192.png",
  "./images/icon-512.png",
  "./images/cover-400.png",
  "./images/qr_whats.jpg",
  "./images/ختم.jpg",
  "./images/certificate_electronic.jpg",
  "./الباب_١_المدخل.html",
  "./الباب_٢_أصحاب_النصف.html",
  "./الباب_٣_أصحاب_الربع.html",
  "./الباب_٤_أصحاب_الثمن.html",
  "./الباب_٥_أصحاب_الثلثين.html",
  "./الباب_٦_أصحاب_الثلث.html",
  "./الباب_٧_أصحاب_السدس.html",
  "./الباب_٨_أحوال_الجدات.html",
  "./الباب_٩_التعصيب.html",
  "./الباب_١٠_الحجب.html",
  "./الباب_١١_العول.html",
  "./الباب_١٢_الرد.html",
  "./الباب_١٣_الانكسار_على_جنس_واحد.html",
  "./الباب_١٤_الانكسار_على_أجناس.html",
  "./الباب_١٥_المناسخات.html",
  "./الباب_١٦_قسمة_التركات.html",
  "./الباب_١٧_الخنثى_والمفقود.html",
  "./الباب_١٨_الحمل.html",
  "./الباب_١٩_الهدمى_والغرقى.html",
  "./الباب_٢٠_ذوو_الأرحام.html",
  "./الباب_٢١_المشتركة.html",
  "./الباب_٢٢_الجد_مع_الإخوة.html",
  "./الباب_٢٣_المعادة.html",
  "./الباب_٢٤_الأكدرية.html",
  "./الباب_٢٥_الوصية.html",
  "./fonts/amiri-1.woff2",
  "./fonts/amiri-2.woff2",
  "./fonts/amiri-3.woff2",
  "./fonts/amiri-4.woff2",
  "./fonts/amiri-5.woff2",
  "./fonts/amiri-6.woff2",
  "./fonts/amiri-7.woff2",
  "./fonts/amiri-8.woff2",
  "./fonts/amiri-9.woff2",
  "./fonts/aref-ruqaa-1.woff2",
  "./fonts/aref-ruqaa-2.woff2",
  "./fonts/aref-ruqaa-3.woff2",
  "./fonts/aref-ruqaa-4.woff2",
  "./fonts/aref-ruqaa-5.woff2",
  "./fonts/aref-ruqaa-6.woff2",
  "./fonts/noto-naskh-1.woff2",
  "./fonts/noto-naskh-2.woff2",
  "./fonts/noto-naskh-3.woff2",
  "./fonts/noto-naskh-4.woff2",
  "./fonts/noto-naskh-5.woff2",
  "./fonts/tajawal-1.woff2",
  "./fonts/tajawal-2.woff2",
  "./fonts/tajawal-3.woff2",
  "./fonts/tajawal-4.woff2",
  "./fonts/tajawal-5.woff2",
  "./fonts/tajawal-6.woff2",
  "./fonts/tajawal-7.woff2",
  "./fonts/tajawal-8.woff2"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          CORE_ASSETS.map((url) =>
            cache.add(new Request(encodeURI(url), { cache: "reload" }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const reqUrl = new URL(e.request.url);
  if (reqUrl.origin !== self.location.origin) return;
  if (/\/admin(?:\.html)?$/i.test(reqUrl.pathname)) return;

  const isCodeAsset =
    e.request.mode === "navigate" ||
    /\.(html|js|css|json)$/i.test(reqUrl.pathname) ||
    reqUrl.pathname.endsWith("/");

  const fetchReq = isCodeAsset
    ? new Request(e.request.url, { cache: "no-cache", credentials: "same-origin" })
    : e.request;

  e.respondWith(
    fetch(fetchReq)
      .then((res) => {
        if (e.request.mode === "navigate" && res.redirected) {
          return Response.redirect(res.url, 302);
        }
        if (res && res.status === 200 && !res.redirected) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy));
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(e.request, { ignoreSearch: true });
        if (cached) return cached;

        if (e.request.mode === "navigate") {
          const home = await caches.match("./index.html", { ignoreSearch: true });
          if (home) return home;
        }
        return new Response("Offline", { status: 503, statusText: "Offline" });
      })
  );
});