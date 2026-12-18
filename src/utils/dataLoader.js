/**
 * 按需分片資料載入器（Phase 1）
 * 支援相對路徑 ./data/...，相容 GitHub Pages 子路徑部署與瀏覽器/SW 快取
 */

import { ALL_SHARD_IDS } from './shards.js';

/* global __BUILD_HASH__ */
const isTestEnv = typeof import.meta !== 'undefined' && Boolean(import.meta.env?.VITEST);
const DATA_VERSION_SUFFIX =
  !isTestEnv && typeof __BUILD_HASH__ === 'string' && __BUILD_HASH__ && __BUILD_HASH__ !== 'local'
    ? `?v=${encodeURIComponent(__BUILD_HASH__)}`
    : '';

const memoryCache = {
  meta: null,
  searchLite: null,
  shards: new Map(),
  inFlight: new Map()
};

const FETCH_TIMEOUT_MS = 15000;

function createTimeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(ms), cleanup: () => {} };
  }
  if (typeof AbortController !== 'undefined') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
  }
  return { signal: undefined, cleanup: () => {} };
}

async function fetchJsonOnce(cacheKey, url, onLoaded) {
  if (memoryCache.inFlight.has(cacheKey)) {
    return memoryCache.inFlight.get(cacheKey);
  }
  const timeoutGuard = createTimeoutSignal(FETCH_TIMEOUT_MS);
  const fetchOptions = timeoutGuard.signal ? { signal: timeoutGuard.signal } : undefined;
  const promise = fetch(url, fetchOptions)
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Failed to fetch ${url} (HTTP ${res.status})`);
      }
      return res.json();
    })
    .then((data) => {
      onLoaded(data);
      memoryCache.inFlight.delete(cacheKey);
      return data;
    })
    .catch((err) => {
      memoryCache.inFlight.delete(cacheKey);
      throw err;
    })
    .finally(() => {
      timeoutGuard.cleanup();
    });

  memoryCache.inFlight.set(cacheKey, promise);
  return promise;
}

export async function loadMetaIndex() {
  if (memoryCache.meta) return memoryCache.meta;
  return fetchJsonOnce('meta', `./data/meta_index.json${DATA_VERSION_SUFFIX}`, (data) => {
    memoryCache.meta = data;
  });
}

/**
 * 將精簡 search_lite.json 資料還原為與 searchMapEntities 相容的輕量地標物件
 * 同時向下相容：
 * - v2 字典壓縮格式：{ v: 2, d: { b, c, p, st, sh }, r: [...] }
 * - v1 原始陣列格式：[[id, name, nameJa, brand, category, prefecture, nearestStation, walkMinutes, lat, lng, shardId], ...]
 */
export function hydrateSearchLiteData(raw) {
  if (raw && !Array.isArray(raw) && raw.v === 2 && raw.d && Array.isArray(raw.r)) {
    const { b = [], c = [], p = [], st = [], sh = [], cu = [], sb = [], cw = [], rg = [] } = raw.d;
    return raw.r.map((t) => ({
      id: t[0],
      name: t[1],
      nameJa: t[2] || t[1],
      brand: b[t[3]] ?? '',
      category: c[t[4]] ?? '',
      prefecture: p[t[5]] ?? '',
      nearestStation: st[t[6]] ?? '',
      walkMinutes: t[7],
      lat: t[8],
      lng: t[9],
      shard: sh[t[10]] ?? '',
      cuisine: t[11] !== undefined ? (cu[t[11]] ?? '') : '',
      subcategory: t[12] !== undefined ? (sb[t[12]] ?? '') : '',
      address: typeof t[13] === 'number' ? (cw[t[13]] ?? '') : (t[13] || ''),
      region: t[14] !== undefined ? (rg[t[14]] ?? '') : '',
      _isLite: true
    }));
  }

  if (!Array.isArray(raw)) return [];
  return raw.map((t) => ({
    id: t[0],
    name: t[1],
    nameJa: t[2] || t[1],
    brand: t[3],
    category: t[4],
    prefecture: t[5],
    nearestStation: t[6],
    walkMinutes: t[7],
    lat: t[8],
    lng: t[9],
    shard: t[10],
    _isLite: true
  }));
}

export async function loadSearchLite() {
  if (memoryCache.searchLite) return memoryCache.searchLite;
  return fetchJsonOnce('searchLite', `./data/search_lite.json${DATA_VERSION_SUFFIX}`, (raw) => {
    memoryCache.searchLite = hydrateSearchLiteData(raw);
  }).then(() => memoryCache.searchLite);
}

export async function loadShard(shardId) {
  if (!ALL_SHARD_IDS.includes(shardId)) return [];
  if (memoryCache.shards.has(shardId)) {
    return memoryCache.shards.get(shardId);
  }
  return fetchJsonOnce(`shard:${shardId}`, `./data/shards/${shardId}.json${DATA_VERSION_SUFFIX}`, (spots) => {
    memoryCache.shards.set(shardId, Array.isArray(spots) ? spots : []);
  });
}

export async function loadShards(shardIds = []) {
  const unique = [...new Set(shardIds)].filter((id) => ALL_SHARD_IDS.includes(id));
  const missing = unique.filter((id) => !memoryCache.shards.has(id));
  if (missing.length > 0) {
    await Promise.all(missing.map((id) => loadShard(id)));
  }
  return getLoadedSpotsSnapshot();
}

export function getLoadedShardIds() {
  return Array.from(memoryCache.shards.keys());
}

export function getLoadedSpotsSnapshot() {
  const merged = [];
  for (const list of memoryCache.shards.values()) {
    for (let i = 0; i < list.length; i++) {
      merged.push(list[i]);
    }
  }
  return merged;
}

export function resetDataLoaderCache() {
  memoryCache.meta = null;
  memoryCache.searchLite = null;
  memoryCache.shards.clear();
  memoryCache.inFlight.clear();
}
