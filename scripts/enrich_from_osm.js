/**
 * =========================================================================
 * OpenStreetMap Overpass API 免費開源補遺腳本 (Zero-Cost POI Enrichment)
 * =========================================================================
 * 依日本地理網格 (0.15° x 0.15°) 批次向 Overpass API 打包拉取具備
 * `opening_hours` / `phone` / `contact:phone` 的商業 POI，並透過
 * 「物理距離 <= 60m + 日文店名正規化雙重驗證」回填缺漏欄位至
 * src/data/osm_enrichment_cache.json。
 *
 * 合規性：完全免費免綁卡、ODbL 開源授權、無 30 天刪除條款、以區域網格打包代替單店洗頻請求。
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import { calculateDistance } from './core/geo.js';
import {
  OSM_CACHE_PATH,
  readJsonCacheSafe,
  normalizeOpeningHoursText,
  isStoreNameCompatible
} from './core/enrichment_merger.js';

const SPOTS_PATH = path.resolve('src/data/spots.json');
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter'
];
const USER_AGENT = 'japan-travel-map-guide/1.0 (https://github.com/imhahac/japan-travel-map-guide)';

/**
 * 將現有地標中缺少營業時間或電話者依 0.15° x 0.15° 空間網格分群，高密度網格優先
 */
export function buildSpatialEnrichmentTiles(spots = [], options = {}) {
  const { targetCategories = null, cellSize = 0.04 } = options;
  const buckets = new Map();

  for (const spot of spots) {
    if (!spot || !Number.isFinite(spot.lat) || !Number.isFinite(spot.lng)) continue;
    if (targetCategories && targetCategories.size > 0 && !targetCategories.has(spot.category)) {
      continue;
    }
    const needsHours = !spot.openingHours;
    const needsPhone = !spot.phone;
    if (!needsHours && !needsPhone) continue;

    const rLat = Math.floor(spot.lat / cellSize);
    const rLng = Math.floor(spot.lng / cellSize);
    const key = `${rLat}:${rLng}`;
    let entry = buckets.get(key);
    if (!entry) {
      entry = {
        key,
        south: Number((rLat * cellSize - 0.002).toFixed(5)),
        west: Number((rLng * cellSize - 0.002).toFixed(5)),
        north: Number(((rLat + 1) * cellSize + 0.002).toFixed(5)),
        east: Number(((rLng + 1) * cellSize + 0.002).toFixed(5)),
        spots: []
      };
      buckets.set(key, entry);
    }
    entry.spots.push(spot);
  }

  return Array.from(buckets.values()).sort((a, b) => b.spots.length - a.spots.length);
}

/**
 * 將 OSM Overpass elements 匹配至單一網格內之地標（嚴格 <= 60m 且店名相容）
 */
export function matchOsmElementsToSpots(tileSpots = [], elements = [], maxDistanceMeters = 60) {
  const matched = new Map();
  const pois = elements
    .map((el) => {
      const lat = el.lat ?? el.center?.lat;
      const lng = el.lon ?? el.center?.lon;
      const tags = el.tags || {};
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const rawHours = tags.opening_hours || '';
      const rawPhone = tags['contact:phone'] || tags.phone || '';
      const openingHours = normalizeOpeningHoursText(rawHours);
      const phone = String(rawPhone || '').split(';')[0].trim();
      if (!openingHours && !phone) return null;

      const candidateNames = [
        tags.name,
        tags['name:ja'],
        tags['name:en'],
        tags.brand,
        tags['brand:ja'],
        tags.branch ? `${tags.name || tags.brand || ''} ${tags.branch}`.trim() : ''
      ].filter(Boolean);

      if (candidateNames.length === 0) return null;

      return {
        osmId: `${el.type}/${el.id}`,
        lat,
        lng,
        candidateNames,
        openingHours,
        phone
      };
    })
    .filter(Boolean);

  for (const spot of tileSpots) {
    let bestPoi = null;
    let bestDist = Infinity;

    for (const poi of pois) {
      if (Math.abs(spot.lat - poi.lat) > 0.001 || Math.abs(spot.lng - poi.lng) > 0.0012) {
        continue;
      }
      const dist = calculateDistance(spot.lat, spot.lng, poi.lat, poi.lng);
      if (dist > maxDistanceMeters) continue;

      const nameTargets = [spot.nameJa, spot.name, spot.brand].filter(Boolean);
      const isCompatible = poi.candidateNames.some((osmName) =>
        nameTargets.some((targetName) => isStoreNameCompatible(targetName, osmName))
      );
      if (!isCompatible) continue;

      if (dist < bestDist) {
        bestDist = dist;
        bestPoi = poi;
      }
    }

    if (bestPoi) {
      matched.set(spot.id, {
        openingHours: !spot.openingHours ? bestPoi.openingHours : '',
        phone: !spot.phone ? bestPoi.phone : '',
        osmId: bestPoi.osmId,
        osmName: bestPoi.candidateNames[0],
        distanceMeters: Math.round(bestDist),
        updatedAt: new Date().toISOString()
      });
    }
  }

  return matched;
}

async function fetchOverpassTile(tile) {
  const bbox = `${tile.south},${tile.west},${tile.north},${tile.east}`;
  const query = `[out:json][timeout:25];(nwr["name"]["opening_hours"](${bbox});nwr["name"]["phone"](${bbox});nwr["name"]["contact:phone"](${bbox}););out center tags;`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const endpoint = OVERPASS_ENDPOINTS[attempt % OVERPASS_ENDPOINTS.length];
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': USER_AGENT
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(28000)
      });
      if (res.status === 429 || res.status === 504 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
      const rawText = await res.text();
      if (!rawText.trim().startsWith('{')) {
        throw new Error(`Overpass 非 JSON 回應 (${rawText.slice(0, 60).replace(/\s+/g, ' ')})`);
      }
      const json = JSON.parse(rawText);
      return Array.isArray(json.elements) ? json.elements : [];
    } catch (err) {
      if (attempt === 1) throw err;
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
  return [];
}

export async function runOsmEnrichment({
  limitTiles = 50,
  categories = [],
  dryRun = false,
  verbose = true
} = {}) {
  if (!fs.existsSync(SPOTS_PATH)) {
    throw new Error('Missing src/data/spots.json — run npm run generate first.');
  }

  const spots = JSON.parse(fs.readFileSync(SPOTS_PATH, 'utf8'));
  const cache = readJsonCacheSafe(OSM_CACHE_PATH, {});
  const targetCategories = categories.length > 0 ? new Set(categories) : null;

  const tiles = buildSpatialEnrichmentTiles(spots, { targetCategories });
  const selectedTiles = limitTiles > 0 ? tiles.slice(0, limitTiles) : tiles;

  if (verbose) {
    console.log(
      `🌍 [OSM Overpass] 共 ${tiles.length} 個待補遺網格，本次預計處理最高密度前 ${selectedTiles.length} 個網格 (涵蓋 ${selectedTiles.reduce((acc, t) => acc + t.spots.length, 0)} 間待補遺地標)...`
    );
  }

  if (dryRun) {
    return { totalTiles: tiles.length, selectedTiles: selectedTiles.length, matchedCount: 0 };
  }

  let matchedHours = 0;
  let matchedPhones = 0;

  for (let i = 0; i < selectedTiles.length; i++) {
    const tile = selectedTiles[i];
    try {
      const elements = await fetchOverpassTile(tile);
      const matches = matchOsmElementsToSpots(tile.spots, elements);

      for (const [spotId, data] of matches.entries()) {
        if (!data.openingHours && !data.phone) continue;
        const prev = cache[spotId] || {};
        cache[spotId] = {
          openingHours: prev.openingHours || data.openingHours || '',
          phone: prev.phone || data.phone || '',
          osmId: data.osmId,
          osmName: data.osmName,
          distanceMeters: data.distanceMeters,
          updatedAt: data.updatedAt
        };
        if (data.openingHours && !prev.openingHours) matchedHours++;
        if (data.phone && !prev.phone) matchedPhones++;
      }

      if (verbose && ((i + 1) % 5 === 0 || i === selectedTiles.length - 1)) {
        console.log(
          `  ✓ 網格進度 [${i + 1}/${selectedTiles.length}] (${tile.key}, POIs: ${elements.length}) ➔ 累積新增營業時間 ${matchedHours}、電話 ${matchedPhones}`
        );
      }

      if ((i + 1) % 10 === 0 || i === selectedTiles.length - 1) {
        fs.writeFileSync(OSM_CACHE_PATH, JSON.stringify(cache, null, 2), 'utf8');
      }
    } catch (err) {
      if (verbose) console.warn(`  ⚠️ 網格 ${tile.key} 查詢略過 (${err.message})`);
    }
    await new Promise((r) => setTimeout(r, 1200));
  }

  fs.writeFileSync(OSM_CACHE_PATH, JSON.stringify(cache, null, 2), 'utf8');
  if (verbose) {
    console.log(
      `✅ [OSM Overpass] 完成！共寫入/更新快取 ${Object.keys(cache).length} 筆（本次新增營業時間 ${matchedHours}、電話 ${matchedPhones}）。`
    );
  }

  return {
    totalTiles: tiles.length,
    selectedTiles: selectedTiles.length,
    matchedHours,
    matchedPhones,
    cacheTotal: Object.keys(cache).length
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const limitArg = args.find((a) => a.startsWith('--limit-tiles='));
  const catsArg = args.find((a) => a.startsWith('--categories='));
  const allFlag = args.includes('--all');
  const dryRun = args.includes('--dry-run');

  const parsedLimit = limitArg ? parseInt(limitArg.split('=')[1], 10) : NaN;
  const limitTiles = allFlag ? 0 : Number.isFinite(parsedLimit) && parsedLimit >= 0 ? parsedLimit : 50;
  const categories = catsArg
    ? catsArg
        .split('=')[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  runOsmEnrichment({ limitTiles, categories, dryRun, verbose: true }).catch((err) => {
    console.error('❌ [OSM Overpass] 執行失敗:', err);
    process.exit(1);
  });
}
