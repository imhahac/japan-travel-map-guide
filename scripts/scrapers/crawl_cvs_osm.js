/**
 * =========================================================================
 * FamilyMart & Lawson 車站生活圈 OSM Overpass 爬蟲 ($0 免費開源)
 * =========================================================================
 * 策略：
 * - 與 7-Eleven 同標準：僅收錄距離 `station_master.json` 實體車站 <= 500m
 *   或 33 座台灣直飛日本機場 <= 1.5km 之門市，維持區域分片輕量秒開。
 * - 穩定 ID：`convenience-fm-${osmId}` / `convenience-lw-${osmId}`
 * - 絕不臆測造假：僅抽取 OSM 明確提供之 `opening_hours`、`phone`、`atm` 標籤。
 * - 多端點 Overpass 輪詢 + 斷點快取 (`src/data/cvs_osm_cache.json`)。
 *
 * 用法：
 *   node scripts/scrapers/crawl_cvs_osm.js [--limit-cells=20] [--dry-run] [--reset-cache]
 */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { calculateDistance, calculateWalkingMinutes } from '../core/geo.js';
import { JAPAN_BOUNDS } from '../core/validator.js';
import { normalizeOpeningHoursText } from '../core/enrichment_merger.js';
import { normalizePrefecture, normalizeRegion } from '../../src/utils/search.js';

const STATION_MASTER_PATH = path.resolve('src/data/station_master.json');
const AIRPORTS_PATH = path.resolve('src/data/airports.json');
const SEED_PATH = path.resolve('src/data/convenience_seed.json');
const CACHE_PATH = path.resolve('src/data/cvs_osm_cache.json');

export const STATION_RADIUS_METERS = 500;
export const AIRPORT_RADIUS_METERS = 1500;
export const DEDUPE_RADIUS_METERS = 50;

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter'
];
const USER_AGENT = 'japan-travel-map-guide/1.0 (https://github.com/imhahac/japan-travel-map-guide)';

const BRAND_META = {
  FamilyMart: {
    prefix: 'fm',
    nameJaPrefix: 'ファミリーマート',
    bookingUrl: 'https://www.family.co.jp/',
    imageUrl: 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=800&q=80',
    baseTags: ['FamiChiki 炸雞', 'FamilyMart 便利商店']
  },
  Lawson: {
    prefix: 'lw',
    nameJaPrefix: 'ローソン',
    bookingUrl: 'https://www.lawson.co.jp/',
    imageUrl: 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=800&q=80',
    baseTags: ['L-Chiki 炸雞', 'Uchi Café 甜點', 'Lawson 便利商店']
  }
};

export function classifyCvsBrand(tags = {}) {
  if (!tags || typeof tags !== 'object') return null;
  if (tags.shop && tags.shop !== 'convenience') return null;
  const raw = `${tags['brand:en'] || ''} ${tags.brand || ''} ${tags['brand:ja'] || ''} ${tags.name || ''} ${tags['name:ja'] || ''} ${tags['name:en'] || ''}`.trim();
  if (!raw) return null;
  // Exclude non-store POIs (ATM kiosks, parcel lockers, coffee machines)
  if (/\b(?:ATM|Loppi|Famiポート|宅配|ロッカー|Ponta|銀行)\b/i.test(tags.name || '') && tags.shop !== 'convenience') {
    return null;
  }
  if (/family\s*mart|ファミリーマート/i.test(raw)) return 'FamilyMart';
  if (/natural\s*lawson|ナチュラルローソン|lawson\s*store\s*100|ローソンストア100|\blawson\b|ローソン/i.test(raw)) {
    return 'Lawson';
  }
  return null;
}

function isValidCoord(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= JAPAN_BOUNDS.minLat &&
    lat <= JAPAN_BOUNDS.maxLat &&
    lng >= JAPAN_BOUNDS.minLng &&
    lng <= JAPAN_BOUNDS.maxLng
  );
}

function buildOsmAddress(tags = {}, fallbackPrefecture = '') {
  if (tags['addr:full']) return String(tags['addr:full']).trim();
  const pref = tags['addr:province'] || fallbackPrefecture || '';
  const city = tags['addr:city'] || '';
  const suburb = tags['addr:quarter'] || tags['addr:suburb'] || tags['addr:neighbourhood'] || '';
  const block = [tags['addr:block_number'], tags['addr:housenumber']].filter(Boolean).join('-');
  const street = tags['addr:street'] || '';
  const prefPrefix = pref && city.startsWith(pref) ? '' : pref;
  const body = `${prefPrefix}${city}${suburb}${street}${block}`.replace(/\s+/g, '').trim();
  return body || fallbackPrefecture || '';
}

/**
 * 依車站與直飛機場座標動態建立地理查詢網格（跳過無人山區與海洋，大幅降低 Overpass 請求量）
 */
export function buildStationCoverageCells(stations = [], airports = [], cellSize = 0.35) {
  const cells = new Map();
  const addPoint = (pt, weight = 1) => {
    if (!pt || !isValidCoord(pt.lat, pt.lng)) return;
    const rLat = Math.floor(pt.lat / cellSize);
    const rLng = Math.floor(pt.lng / cellSize);
    const key = `${rLat}:${rLng}`;
    let cell = cells.get(key);
    if (!cell) {
      cell = {
        key,
        south: Number((rLat * cellSize - 0.015).toFixed(4)),
        west: Number((rLng * cellSize - 0.015).toFixed(4)),
        north: Number(((rLat + 1) * cellSize + 0.015).toFixed(4)),
        east: Number(((rLng + 1) * cellSize + 0.015).toFixed(4)),
        hubCount: 0
      };
      cells.set(key, cell);
    }
    cell.hubCount += weight;
  };
  stations.forEach((s) => addPoint(s, 1));
  airports.forEach((a) => addPoint(a, 2));
  return Array.from(cells.values()).sort((a, b) => b.hubCount - a.hubCount);
}

export function findNearestHub(lat, lng, stations = [], airports = []) {
  let bestStation = null;
  let bestStationDist = Infinity;
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    if (Math.abs(st.lat - lat) > 0.008 || Math.abs(st.lng - lng) > 0.01) continue;
    const d = calculateDistance(lat, lng, st.lat, st.lng);
    if (d < bestStationDist) {
      bestStationDist = d;
      bestStation = st;
    }
  }
  if (bestStation && bestStationDist <= STATION_RADIUS_METERS) {
    return { kind: 'station', hub: bestStation, distMeters: bestStationDist };
  }

  let bestAirport = null;
  let bestAirportDist = Infinity;
  for (let i = 0; i < airports.length; i++) {
    const ap = airports[i];
    if (Math.abs(ap.lat - lat) > 0.02 || Math.abs(ap.lng - lng) > 0.025) continue;
    const d = calculateDistance(lat, lng, ap.lat, ap.lng);
    if (d < bestAirportDist) {
      bestAirportDist = d;
      bestAirport = ap;
    }
  }
  if (bestAirport && bestAirportDist <= AIRPORT_RADIUS_METERS) {
    return { kind: 'airport', hub: bestAirport, distMeters: bestAirportDist };
  }
  return null;
}

export function osmElementToCvsRecord(el, stations = [], airports = []) {
  if (!el || !el.id) return null;
  const lat = Number(el.lat ?? el.center?.lat);
  const lng = Number(el.lon ?? el.center?.lon);
  if (!isValidCoord(lat, lng)) return null;

  const tags = el.tags || {};
  const brand = classifyCvsBrand(tags);
  if (!brand) return null;

  const nearest = findNearestHub(lat, lng, stations, airports);
  if (!nearest) return null;

  const meta = BRAND_META[brand];
  const rawName = String(tags.name || tags['name:ja'] || tags.brand || meta.nameJaPrefix).trim();
  const branch = String(tags.branch || '').trim();
  const nameJa = branch && !rawName.includes(branch) ? `${rawName} ${branch}` : rawName;
  const displayName = nameJa
    .replace(/^ファミリーマート\s*/, 'FamilyMart ')
    .replace(/^ナチュラルローソン\s*/, 'Natural Lawson ')
    .replace(/^ローソンストア100\s*/, 'Lawson Store 100 ')
    .replace(/^ローソン\s*/, 'Lawson ')
    .trim();

  const hubPref = nearest.hub.prefecture || '';
  const addrRaw = buildOsmAddress(tags, hubPref);
  const pref = normalizePrefecture(hubPref, addrRaw, nameJa, lat, lng);
  const region = normalizeRegion(nearest.hub.region || '', pref);

  const openingHours = normalizeOpeningHoursText(tags.opening_hours || '');
  const phone = String(tags['contact:phone'] || tags.phone || '').split(';')[0].trim();
  const has24h = /24\/7|24時間|24小時/.test(`${tags.opening_hours || ''} ${openingHours}`);
  const hasAtm = tags.atm === 'yes' || /\bATM\b/i.test(nameJa);
  const isTaxFree = tags.tax_free === 'yes' || /免税|免稅/.test(String(tags.description || ''));

  const tagsList = [...meta.baseTags];
  if (has24h) tagsList.push('24小時營業');
  if (hasAtm) tagsList.push('ATM 提款');
  if (isTaxFree) tagsList.push('免稅退稅服務');
  if (/ナチュラルローソン|Natural Lawson/i.test(nameJa)) tagsList.push('Natural Lawson');
  if (/ローソンストア100|Lawson Store 100/i.test(nameJa)) tagsList.push('百元生鮮超商');

  const isStation = nearest.kind === 'station';
  const walkMinutes = isStation ? calculateWalkingMinutes(nearest.distMeters) : null;
  const nearestStation = isStation ? nearest.hub.name : '周邊生活圈';
  const stationLine = isStation ? (nearest.hub.line || 'JR / 私鐵') : '';
  const stationAccess = isStation
    ? `步行約 ${walkMinutes} 分鐘`
    : `距${nearest.hub.name}約 ${Math.round(nearest.distMeters)}m`;

  return {
    id: `convenience-${meta.prefix}-${el.id}`,
    category: '便利商店',
    subcategory: '超商門市',
    brand,
    name: displayName || brand,
    nameJa,
    region,
    prefecture: pref,
    nearestStation,
    stationLine,
    stationAccess,
    walkMinutes,
    address: addrRaw,
    coordinates: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    phone,
    openingHours,
    bookingUrl: (() => {
      const rawUrl = String(tags.website || tags['contact:website'] || '').trim();
      return /^https?:\/\//i.test(rawUrl) ? rawUrl : meta.bookingUrl;
    })(),
    imageUrl: meta.imageUrl,
    tags: tagsList.join(', '),
    notes: isStation
      ? `${brand} 車站生活圈門市（距${nearestStation}約 ${Math.round(nearest.distMeters)}m）。`
      : `${brand} ${nearest.hub.name}周邊門市（約 ${Math.round(nearest.distMeters)}m）。`,
    source: 'osm_overpass'
  };
}

export function dedupeCvsRecords(existing = [], incoming = []) {
  const result = [...existing];
  for (const item of incoming) {
    if (!item || !isValidCoord(item.lat, item.lng)) continue;
    const duplicateIdx = result.findIndex((r) => {
      if (r.id && item.id && r.id === item.id) return true;
      if (r.brand !== item.brand) return false;
      if (Math.abs(r.lat - item.lat) > 0.0007 || Math.abs(r.lng - item.lng) > 0.0008) return false;
      return calculateDistance(r.lat, r.lng, item.lat, item.lng) <= DEDUPE_RADIUS_METERS;
    });
    if (duplicateIdx === -1) {
      result.push(item);
    } else {
      // 保留既有人工／官方記錄，僅補齊缺漏之 openingHours / phone
      const cur = result[duplicateIdx];
      if (!cur.openingHours && item.openingHours) cur.openingHours = item.openingHours;
      if (!cur.phone && item.phone) cur.phone = item.phone;
    }
  }
  return result;
}

async function fetchOverpassCell(cell, attemptOffset = 0) {
  const ql = `[out:json][timeout:35];(node["shop"="convenience"]["brand"~"FamilyMart|ファミリーマート|Lawson|ローソン",i](${cell.south},${cell.west},${cell.north},${cell.east});node["shop"="convenience"]["name"~"ファミリーマート|FamilyMart|ローソン|Lawson",i](${cell.south},${cell.west},${cell.north},${cell.east}););out body;`;
  for (let i = 0; i < OVERPASS_ENDPOINTS.length; i++) {
    const endpoint = OVERPASS_ENDPOINTS[(attemptOffset + i) % OVERPASS_ENDPOINTS.length];
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': USER_AGENT
        },
        body: `data=${encodeURIComponent(ql)}`,
        signal: AbortSignal.timeout(45000)
      });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
        continue;
      }
      if (!res.ok) return null;
      const json = await res.json();
      return Array.isArray(json.elements) ? json.elements : [];
    } catch {
      await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
    }
  }
  return null;
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

export async function runCvsOsmCrawl({ limitCells = 999, dryRun = false, resetCache = false } = {}) {
  const stations = readJsonSafe(STATION_MASTER_PATH, []);
  const airports = readJsonSafe(AIRPORTS_PATH, []);
  const existing = readJsonSafe(SEED_PATH, []);
  const cache = resetCache ? {} : readJsonSafe(CACHE_PATH, {});

  const cells = buildStationCoverageCells(stations, airports, 0.35);
  console.log(`🏪 [CVS OSM] 共建立 ${cells.length} 個含車站／機場網格（既有便利商店種子: ${existing.length} 筆）`);

  let fetchedCells = 0;
  let failedCells = 0;
  let consecutiveFailures = 0;
  const collectedRecords = [];

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (Array.isArray(cache[cell.key])) {
      for (const rec of cache[cell.key]) {
        if (rec && rec.bookingUrl && !/^https?:\/\//i.test(rec.bookingUrl)) {
          rec.bookingUrl = BRAND_META[rec.brand]?.bookingUrl || '';
        }
        collectedRecords.push(rec);
      }
      continue;
    }
    if (fetchedCells >= limitCells) break;

    fetchedCells += 1;
    const elements = await fetchOverpassCell(cell, i);
    if (elements === null) {
      failedCells += 1;
      consecutiveFailures += 1;
      console.warn(`  ⚠️ [${fetchedCells}] 網格 ${cell.key} Overpass 查詢逾時，略過（下次續傳）`);
      if (consecutiveFailures >= 4) {
        console.warn(`  🛑 連續失敗 ${consecutiveFailures} 格，提前停止並保存快取，避免觸發限流。`);
        break;
      }
      await new Promise((r) => setTimeout(r, 4000));
      continue;
    }
    consecutiveFailures = 0;
    const recs = elements
      .map((el) => osmElementToCvsRecord(el, stations, airports))
      .filter(Boolean);
    cache[cell.key] = recs;
    collectedRecords.push(...recs);
    console.log(`  ✓ [${fetchedCells}/${Math.min(limitCells, cells.length)}] ${cell.key} (樞紐 ${cell.hubCount}): OSM ${elements.length} 筆 → 500m站圈 ${recs.length} 筆`);

    if (!dryRun && fetchedCells % 2 === 0) {
      fs.writeFileSync(CACHE_PATH, JSON.stringify(cache), 'utf8');
    }
    await new Promise((r) => setTimeout(r, 3000));
  }

  if (!dryRun) {
    fs.writeFileSync(CACHE_PATH, JSON.stringify(cache), 'utf8');
  }

  const merged = dedupeCvsRecords(existing, collectedRecords);
  const fmCount = merged.filter((r) => r.brand === 'FamilyMart').length;
  const lwCount = merged.filter((r) => r.brand === 'Lawson').length;
  const sevCount = merged.filter((r) => r.brand === '7-Eleven').length;

  console.log(`\n📊 合併結果：共 ${merged.length} 筆 (FamilyMart: ${fmCount}, Lawson: ${lwCount}, 7-Eleven(seed): ${sevCount}) | 失敗網格: ${failedCells}`);
  if (!dryRun && merged.length >= existing.length) {
    fs.writeFileSync(SEED_PATH, JSON.stringify(merged, null, 2), 'utf8');
    console.log(`💾 已寫入 ${SEED_PATH}`);
  }
  return { total: merged.length, fmCount, lwCount, failedCells };
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCli) {
  const args = process.argv.slice(2);
  const limitArg = args.find((a) => a.startsWith('--limit-cells='));
  const limitCells = limitArg ? parseInt(limitArg.split('=')[1], 10) : 999;
  const dryRun = args.includes('--dry-run');
  const resetCache = args.includes('--reset-cache');
  runCvsOsmCrawl({ limitCells, dryRun, resetCache }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
