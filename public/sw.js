/**
 * 日本在地導覽地圖 Service Worker (Phase 1 PWA)
 * - 嚴格採用相對路徑，相容 GitHub Pages 子路徑 (/japan-travel-map-guide/)
 * - 僅快取同源靜態資源與 ./data/ 分片 JSON，絕不快取第三方跨域無 CORS 地圖圖磚（防止 Opaque Response 配額膨脹）
 */

const SHELL_CACHE = 'japan-map-shell-0.4.1-r2';
const DATA_CACHE = 'japan-map-data-0.4.1-r2';
const OFFLINE_PACKS_CACHE = 'japan-map-offline-packs-v1';
const VALID_CACHES = new Set([SHELL_CACHE, DATA_CACHE, OFFLINE_PACKS_CACHE]);

const PRECACHE_SHELL_URLS = ['./', './index.html', './manifest.webmanifest'];
const PRECACHE_ASSET_URLS = [];
const PRECACHE_DATA_URLS = ['./data/meta_index.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(SHELL_CACHE).then((cache) => cache.addAll([...PRECACHE_SHELL_URLS, ...PRECACHE_ASSET_URLS])).catch(() => {}),
      caches.open(DATA_CACHE).then((cache) => cache.addAll(PRECACHE_DATA_URLS)).catch(() => {})
    ]).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !VALID_CACHES.has(k)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // 嚴格略過所有第三方來源（包含 GSI / Esri / OSM 地圖圖磚），避免 Opaque Response 撐爆儲存配額
  if (url.origin !== self.location.origin) {
    return;
  }

  // 嚴格不快取 version.json，確保前端「檢查最新靜態版本」永遠直連伺服器
  if (url.pathname.endsWith('/version.json')) {
    return;
  }

  // 1. 分片資料 JSON (/data/*.json)：Network-First（有網永遠取最新資料避免版本錯位，離線自動忽略 ?v= 參數回退快取）
  if (url.pathname.includes('/data/') && url.pathname.endsWith('.json')) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        try {
          const res = await fetch(request);
          const contentType = res?.headers?.get('content-type') || '';
          if (res && res.ok && /application\/json/i.test(contentType)) {
            cache.put(request, res.clone()).catch(() => {});
            return res;
          }
          if (res && res.ok) return res;
          const cached =
            (await cache.match(request, { ignoreSearch: true })) ||
            (await caches.match(request, { ignoreSearch: true }));
          return cached || res;
        } catch {
          const cached =
            (await cache.match(request, { ignoreSearch: true })) ||
            (await caches.match(request, { ignoreSearch: true }));
          return cached || new Response(JSON.stringify({ error: 'offline' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      })
    );
    return;
  }

  // 2. Vite Hashed Assets (/assets/*)：Cache-First（離線失敗保護避免 Unhandled Rejection）
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const res = await fetch(request);
          if (res && res.ok) {
            cache.put(request, res.clone()).catch(() => {});
          }
          return res;
        } catch {
          return new Response('Offline asset unavailable', {
            status: 503,
            statusText: 'Service Unavailable'
          });
        }
      })
    );
    return;
  }

  // 3. 頁面導航請求：Network-First，離線回退快取首頁
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy).catch(() => {})).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(request).then((m) => m || caches.match('./index.html')))
    );
  }
});
