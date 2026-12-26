/**
 * v0.3.0 未收錄日本地點即時線上搜尋引擎
 * - 雙軌免費 CORS 友善來源：OSM Photon (主) + 日本國土地理院 GSI (輔) + Google Maps 外開兜底
 * - 內建繁中常見日本地標 → 日文對照表，提升命中率
 * - 嚴格 GSI 相關性守門，杜絕單字誤配到北海道
 * - 內建 1.2s 節流保護、記憶體快取、50m 去重與日本國土座標驗證
 */

import { calculateDistance } from './geo.js';
import { normalizePrefecture, normalizeRegion } from './search.js';
import { getShardIdForSpot } from './shards.js';

export const EXTERNAL_THROTTLE_MS = 1200;
export const EXTERNAL_TIMEOUT_MS = 6000;
export const MAX_EXTERNAL_NAME_LEN = 60;
export const MAX_EXTERNAL_ADDR_LEN = 100;

const TW_TO_JA_LANDMARKS = [
  ['東京晴空塔', '東京スカイツリー'],
  ['晴空塔', '東京スカイツリー'],
  ['東京鐵塔', '東京タワー'],
  ['美麗海水族館', '沖縄美ら海水族館'],
  ['環球影城', 'ユニバーサル・スタジオ・ジャパン'],
  ['東京迪士尼海洋', '東京ディズニーシー'],
  ['東京迪士尼', '東京ディズニーランド'],
  ['迪士尼', '東京ディズニーランド'],
  ['伏見稻荷', '伏見稲荷大社'],
  ['黑門市場', '黒門市場'],
  ['心齋橋', '心斎橋'],
  ['淺草寺', '浅草寺'],
  ['淺草', '浅草'],
  ['澀谷', '渋谷'],
  ['橫濱', '横浜'],
  ['廣島', '広島'],
  ['沖繩', '沖縄'],
  ['國際通', '国際通り'],
  ['美國村', '美浜アメリカンビレッジ'],
  ['表參道', '表参道'],
  ['築地', '築地'],
  ['台場', 'お台場'],
  ['藍瓶咖啡', 'Blue Bottle Coffee']
];

const JA_ADDRESS_HINT_REGEX = /(東京都|北海道|大阪府|京都府|.{2,3}[県縣]|〒\d{3}|\d+[-－]\d+|丁目|番地)/;

const queryCache = new Map();
let lastRequestTimestamp = 0;

export function translateToJapaneseQuery(rawQuery) {
  let q = String(rawQuery || '').trim();
  if (!q) return '';
  for (const [tw, ja] of TW_TO_JA_LANDMARKS) {
    if (q.includes(tw)) {
      q = q.split(tw).join(ja);
    }
  }
  return q;
}

function isValidJapanCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    !Number.isNaN(lat) &&
    !Number.isNaN(lng) &&
    lat >= 24 &&
    lat <= 46 &&
    lng >= 122 &&
    lng <= 146
  );
}

function cleanText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 32 && code !== 127) out += raw[i];
  }
  return out.trim().slice(0, maxLen);
}

function makeCustomSpotId(name, lat, lng) {
  const latPart = Math.round(lat * 10000);
  const lngPart = Math.round(lng * 10000);
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
  }
  return `custom-${latPart}-${lngPart}-${Math.abs(hash).toString(36).slice(0, 5)}`;
}

export function normalizePhotonFeatures(data) {
  const features = Array.isArray(data?.features) ? data.features : [];
  const results = [];

  for (const feat of features) {
    const coords = feat?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!isValidJapanCoord(lat, lng)) continue;

    const p = feat.properties || {};
    const name = cleanText(p.name || p.street || p.locality || p.city || '', MAX_EXTERNAL_NAME_LEN);
    if (!name) continue;

    const addrParts = [p.state, p.county, p.city, p.district, p.street, p.housenumber]
      .filter((x, idx, arr) => x && arr.indexOf(x) === idx);
    const address = cleanText(addrParts.join(' '), MAX_EXTERNAL_ADDR_LEN) || name;
    const prefecture = normalizePrefecture(p.state || '', address, name, lat, lng);
    const region = normalizeRegion('', prefecture);
    const roundedLat = Number(lat.toFixed(5));
    const roundedLng = Number(lng.toFixed(5));

    results.push({
      id: makeCustomSpotId(name, roundedLat, roundedLng),
      name,
      nameJa: name,
      category: '自訂私房點',
      subcategory: '外部地點',
      brand: '外部地點',
      prefecture,
      region,
      shard: getShardIdForSpot({ prefecture, region }),
      address,
      lat: roundedLat,
      lng: roundedLng,
      nearestStation: '',
      walkMinutes: null,
      tags: ['外部查點'],
      isExternal: true,
      isCustom: true,
      source: 'OSM Photon'
    });
  }
  return results;
}

/**
 * 嚴格過濾 GSI 回傳結果，防止如「東京晴空塔」因開頭「東」字被誤配到「北海道札幌市東区」
 */
export function normalizeGsiFeatures(data, rawQuery, jaQuery) {
  if (!Array.isArray(data)) return [];
  const looksLikeAddress = JA_ADDRESS_HINT_REGEX.test(jaQuery) || JA_ADDRESS_HINT_REGEX.test(rawQuery);
  const queryStem = jaQuery.replace(/\s+/g, '').toLowerCase();
  const rawStem = rawQuery.replace(/\s+/g, '').toLowerCase();

  const results = [];
  for (const feat of data.slice(0, 6)) {
    const coords = feat?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!isValidJapanCoord(lat, lng)) continue;

    const title = cleanText(feat?.properties?.title || '', MAX_EXTERNAL_NAME_LEN);
    if (!title) continue;

    const normTitle = title.replace(/\s+/g, '').toLowerCase();
    // 相關性守門：必須為地址格式，或 title 與查詢有 >= 2 字連續交集（且不能僅命中單一「東/西/南/北」）
    const directMatch =
      (queryStem.length >= 2 && (normTitle.includes(queryStem) || queryStem.includes(normTitle))) ||
      (rawStem.length >= 2 && (normTitle.includes(rawStem) || rawStem.includes(normTitle)));

    if (!looksLikeAddress && !directMatch) {
      continue;
    }

    const prefecture = normalizePrefecture('', title, title, lat, lng);
    const region = normalizeRegion('', prefecture);
    const roundedLat = Number(lat.toFixed(5));
    const roundedLng = Number(lng.toFixed(5));

    results.push({
      id: makeCustomSpotId(title, roundedLat, roundedLng),
      name: title,
      nameJa: title,
      category: '自訂私房點',
      subcategory: '外部地點',
      brand: '外部地點',
      prefecture,
      region,
      shard: getShardIdForSpot({ prefecture, region }),
      address: cleanText(title, MAX_EXTERNAL_ADDR_LEN),
      lat: roundedLat,
      lng: roundedLng,
      nearestStation: '',
      walkMinutes: null,
      tags: ['國土地理院'],
      isExternal: true,
      isCustom: true,
      source: 'GSI'
    });
  }
  return results;
}

export function dedupeExternalResults(list, radiusMeters = 50) {
  const deduped = [];
  for (const item of list) {
    const duplicate = deduped.some(
      (existing) => calculateDistance(existing.lat, existing.lng, item.lat, item.lng) <= radiusMeters
    );
    if (!duplicate) {
      deduped.push(item);
    }
  }
  return deduped;
}

/**
 * 執行免費雙軌日本外部地點搜尋（OSM Photon + GSI）
 */
function createTimeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(ms), cleanup: () => {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
}

export async function searchExternalJapanPlaces(rawQuery, { center = null, bypassThrottle = false, signal = null } = {}) {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return { results: [], fromCache: false, error: null };

  const jaQuery = translateToJapaneseQuery(trimmed);
  const cacheKey = `${jaQuery.toLowerCase()}::${center ? `${center.lat.toFixed(1)},${center.lng.toFixed(1)}` : 'jp'}`;

  if (queryCache.has(cacheKey)) {
    return { results: queryCache.get(cacheKey), fromCache: true, error: null };
  }
  if (queryCache.size >= 100) {
    const oldestKey = queryCache.keys().next().value;
    if (oldestKey !== undefined) queryCache.delete(oldestKey);
  }

  const now = Date.now();
  if (!bypassThrottle && now < lastRequestTimestamp + EXTERNAL_THROTTLE_MS) {
    const scheduledAt = Math.max(now, lastRequestTimestamp + EXTERNAL_THROTTLE_MS);
    const waitMs = scheduledAt - now;
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, waitMs);
      if (signal) {
        const onAbort = () => {
          clearTimeout(timer);
          resolve();
        };
        if (signal.aborted) {
          onAbort();
        } else {
          signal.addEventListener('abort', onAbort, { once: true });
        }
      }
    });
    if (signal?.aborted) {
      return { results: [], fromCache: false, error: null };
    }
    lastRequestTimestamp = Date.now();
  } else {
    lastRequestTimestamp = now;
  }

  if (signal?.aborted) {
    return { results: [], fromCache: false, error: null };
  }

  let photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(jaQuery)}&bbox=122.9,24.0,145.9,45.6&limit=6`;
  if (center && isValidJapanCoord(center.lat, center.lng)) {
    photonUrl += `&lat=${center.lat.toFixed(4)}&lon=${center.lng.toFixed(4)}`;
  }
  const gsiUrl = `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(jaQuery)}`;

  let failedCount = 0;
  const photonTimeout = createTimeoutSignal(EXTERNAL_TIMEOUT_MS);
  const gsiTimeout = createTimeoutSignal(EXTERNAL_TIMEOUT_MS);
  const combineSignals = (timeoutSig) => {
    if (!signal) return timeoutSig;
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
      return AbortSignal.any([signal, timeoutSig]);
    }
    const ctrl = new AbortController();
    const forward = () => ctrl.abort();
    if (signal.aborted || timeoutSig.aborted) ctrl.abort();
    else {
      signal.addEventListener('abort', forward, { once: true });
      timeoutSig.addEventListener('abort', forward, { once: true });
    }
    return ctrl.signal;
  };
  const [photonData, gsiData] = await Promise.all([
    fetch(photonUrl, { signal: combineSignals(photonTimeout.signal) })
      .then((res) => {
        if (!res.ok) {
          failedCount++;
          return null;
        }
        return res.json();
      })
      .catch(() => {
        failedCount++;
        return null;
      })
      .finally(() => photonTimeout.cleanup()),
    fetch(gsiUrl, { signal: combineSignals(gsiTimeout.signal) })
      .then((res) => {
        if (!res.ok) {
          failedCount++;
          return null;
        }
        return res.json();
      })
      .catch(() => {
        failedCount++;
        return null;
      })
      .finally(() => gsiTimeout.cleanup())
  ]);

  if (failedCount === 2) {
    return { results: [], fromCache: false, error: '目前無法連線至線上地圖服務（可能處於離線或訊號不穩），建議改用 Google Maps 搜尋' };
  }

  const photonResults = normalizePhotonFeatures(photonData);
  const gsiResults = normalizeGsiFeatures(gsiData, trimmed, jaQuery);
  const merged = dedupeExternalResults([...photonResults, ...gsiResults], 50).slice(0, 8);

  if (failedCount === 0) {
    queryCache.set(cacheKey, merged);
  }
  return { results: merged, fromCache: false, error: null };
}

export function resetExternalSearchCache() {
  queryCache.clear();
  lastRequestTimestamp = 0;
}
