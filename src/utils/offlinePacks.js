/**
 * 離線地區資料包管理（Cache Storage API）
 * 讓旅客出發前在 Wi-Fi 下預先快取特定區域分片，於地下鐵或無訊號環境仍可離線查店。
 */

function getBaseUrl() {
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

export const OFFLINE_CACHE_NAME = 'japan-map-offline-packs-v1';
const META_KEY = 'japan_map_offline_packs_meta_v1';

export const OFFLINE_PACK_DEFINITIONS = [
  { id: 'core', label: '核心索引與車站', desc: '車站錨點、機場樞紐、全域輕量搜尋索引', files: ['data/meta_index.json', 'data/stations.json', 'data/airports.json', 'data/search_lite.json'] },
  { id: 'tokyo', label: '東京・首都圈', desc: '東京都全區飯店、美食、超商與藥妝', files: ['data/shards/tokyo.json'] },
  { id: 'kinki', label: '關西（大阪/京都/神戶）', desc: '大阪、京都、兵庫、奈良、滋賀、和歌山', files: ['data/shards/kinki.json'] },
  { id: 'hokkaido', label: '北海道', desc: '札幌、小樽、函館、旭川、釧路與新千歲', files: ['data/shards/hokkaido.json'] },
  { id: 'kyushu', label: '九州', desc: '福岡、熊本、鹿兒島、長崎、大分、佐賀、宮崎', files: ['data/shards/kyushu.json'] },
  { id: 'chubu', label: '中部・北陸', desc: '名古屋、金澤、富山、長野、靜岡、山梨、新潟', files: ['data/shards/chubu.json'] },
  { id: 'tohoku', label: '東北', desc: '仙台、青森、盛岡、秋田、山形、福島', files: ['data/shards/tohoku.json'] },
  { id: 'chugoku_shikoku', label: '中國・四國', desc: '廣島、岡山、高松、松山、高知、德島', files: ['data/shards/chugoku_shikoku.json'] },
  { id: 'okinawa', label: '沖繩', desc: '那霸、石垣島、沖繩本島景點與門市', files: ['data/shards/okinawa.json'] }
];

export function isOfflineCacheSupported() {
  return typeof window !== 'undefined' && 'caches' in window && typeof fetch === 'function';
}

export function loadOfflinePackMeta() {
  try {
    const raw = window.localStorage.getItem(META_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveOfflinePackMeta(meta) {
  try {
    window.localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage quota errors
  }
}

export async function downloadOfflinePack(packId, onProgress = null) {
  if (!isOfflineCacheSupported()) {
    throw new Error('此瀏覽器環境不支援離線快取功能');
  }
  const def = OFFLINE_PACK_DEFINITIONS.find((p) => p.id === packId);
  if (!def) throw new Error(`未知離線資料包：${packId}`);

  const base = getBaseUrl();
  const cache = await window.caches.open(OFFLINE_CACHE_NAME);
  let totalBytes = 0;

  for (let i = 0; i < def.files.length; i++) {
    const rel = def.files[i];
    const url = `${base}${rel}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`無法下載 ${rel} (HTTP ${res.status})`);
    const blob = await res.clone().blob();
    totalBytes += blob.size;
    await cache.put(url, res);
    onProgress?.({ done: i + 1, total: def.files.length, bytes: totalBytes });
  }

  const meta = loadOfflinePackMeta();
  meta[packId] = { bytes: totalBytes, cachedAt: new Date().toISOString() };
  saveOfflinePackMeta(meta);
  return meta[packId];
}

export async function removeOfflinePack(packId) {
  if (!isOfflineCacheSupported()) return;
  const def = OFFLINE_PACK_DEFINITIONS.find((p) => p.id === packId);
  if (!def) return;
  const base = getBaseUrl();
  const cache = await window.caches.open(OFFLINE_CACHE_NAME);
  for (const rel of def.files) {
    await cache.delete(`${base}${rel}`);
  }
  const meta = loadOfflinePackMeta();
  delete meta[packId];
  saveOfflinePackMeta(meta);
}

export async function clearAllOfflinePacks() {
  if (!isOfflineCacheSupported()) return;
  await window.caches.delete(OFFLINE_CACHE_NAME);
  saveOfflinePackMeta({});
}

export function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
