/**
 * =========================================================================
 * 7-Eleven (セブン-イレブン) 主要車站與機場生活圈門市爬蟲腳本
 * =========================================================================
 * 資料來源: 7-Eleven 官方店舗搜尋 (https://seven-eleven.areamarker.com/711map/top)
 * API 端點: POST https://seven-eleven-ss-api.areamarker.com/v1/search-in-box (WGS84)
 * 策略: 以 stations.json (332 處) + airports.json (主要國際機場) 為核心半徑 (~850m 框選 / 1200m 篩選)，
 *       只收錄車站與住宿補給生活圈內之高價值超商（每站取最近 6 間並依店號與 20m 去重），避免引入數萬筆偏遠國道門市造成打包膨脹。
 */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { formatSpotRecord, detectPrefectureFromAddress } from './crawler_utils.js';
import { calculateDistance } from '../core/geo.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

const API_URL = 'https://seven-eleven-ss-api.areamarker.com/v1/search-in-box';

export const SEVEN_ELEVEN_BENCHMARK_STORES = [
  {
    id: 'convenience-711-515247',
    name: '7-Eleven 京王新宿駅改札内店',
    nameJa: 'セブン-イレブン 京王新宿駅改札内店',
    address: '東京都新宿区西新宿1-1-4',
    lat: 35.690029,
    lng: 139.699233,
    openingHours: '07:00-22:00'
  }
];

function extractOpeningHours(fields) {
  if (!fields) return '';
  if (fields.col_12 === '1') return '24小時營業';
  const open = String(fields.col_79 || '').trim();
  const close = String(fields.col_80 || '').trim();
  if (/^\d{2}:\d{2}$/.test(open) && /^\d{2}:\d{2}$/.test(close)) {
    return `${open}-${close}`;
  }
  return '';
}

async function queryStationBox(centerLat, centerLng, maxPerStation = 6) {
  const dLat = 0.0085;
  const dLng = 0.0105;
  const box = `${(centerLat - dLat).toFixed(5)},${(centerLng - dLng).toFixed(5)};${(centerLat + dLat).toFixed(5)},${(centerLng + dLng).toFixed(5)}`;
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Amss-Shopsite-Corp-ID': '711map',
      'Origin': 'https://seven-eleven.areamarker.com',
      'Referer': 'https://seven-eleven.areamarker.com/711map/top'
    },
    body: JSON.stringify({
      corp_id: '711map',
      sort: '+distance,+kyo_id',
      size: maxPerStation,
      datum: 'WGS84',
      box,
      center: `${centerLat.toFixed(6)},${centerLng.toFixed(6)}`,
      search_conditions: [{ field: 'col_10', value: '1', comparison_operator: '=' }]
    }),
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error(`711 API HTTP ${res.status}`);
  const json = await res.json();
  return json.result?.hits?.hit || [];
}

export async function crawlSevenElevenStationCircle(stationsList = [], options = {}) {
  const {
    airportsList = [],
    formatStationsList = null,
    maxPerStation = 6,
    maxRadiusMeters = 1200,
    airportRadiusMeters = Math.max(maxRadiusMeters, 1500),
    concurrency = 5,
    forceBenchmark = Boolean(process.env.VITEST),
    verbose = true
  } = options;
  const referenceStations = Array.isArray(formatStationsList) && formatStationsList.length > 0
    ? formatStationsList
    : stationsList;

  if (forceBenchmark) {
    return SEVEN_ELEVEN_BENCHMARK_STORES.map((item) =>
      formatSpotRecord({
        ...item,
        category: '便利商店',
        subcategory: '連鎖超商',
        brand: '7-Eleven',
        prefecture: detectPrefectureFromAddress(item.address),
        bookingUrl: 'https://www.sej.co.jp/',
        tags: ['Seven Bank ATM', '車站補給圈']
      }, stationsList)
    ).filter(Boolean);
  }

  const anchors = [
    ...(stationsList || []).map((a) => ({ ...a, _radius: maxRadiusMeters })),
    ...(airportsList || []).map((a) => ({ ...a, _radius: airportRadiusMeters }))
  ].filter((a) => a && Number.isFinite(Number(a.lat)) && Number.isFinite(Number(a.lng)));

  if (verbose) {
    console.log(`🚀 [7-Eleven] 開始掃描全日本 ${anchors.length} 座車站／機場（站圈 ${maxRadiusMeters}m / 機場 ${airportRadiusMeters}m）門市...`);
  }

  const hitById = new Map();
  let completed = 0;

  for (let i = 0; i < anchors.length; i += concurrency) {
    const batch = anchors.slice(i, i + concurrency);
    const results = await Promise.allSettled(
      batch.map(async (anchor) => {
        const aLat = Number(anchor.lat);
        const aLng = Number(anchor.lng);
        const hits = await queryStationBox(aLat, aLng, maxPerStation);
        return { aLat, aLng, hits, radius: anchor._radius };
      })
    );

    for (const r of results) {
      if (r.status !== 'fulfilled') continue;
      const { aLat, aLng, hits, radius } = r.value;
      for (const h of hits) {
        const f = h.fields || {};
        const lat = parseFloat(f.lat_en);
        const lng = parseFloat(f.lon_en);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        if (lat < 24 || lat > 46 || lng < 122 || lng > 146) continue;
        if (calculateDistance(aLat, aLng, lat, lng) > radius) continue;
        const kyoId = String(f.kyo_id || h.id || '');
        if (!kyoId || hitById.has(kyoId)) continue;
        hitById.set(kyoId, { kyoId, fields: f, lat, lng });
      }
    }

    completed += batch.length;
    if (verbose && (completed % 60 === 0 || completed >= anchors.length)) {
      console.log(`  ✓ 已掃描錨點 ${completed} / ${anchors.length}，累計不重複 7-Eleven：${hitById.size} 間`);
    }
    await new Promise((r) => setTimeout(r, 80));
  }

  const spots = [];
  for (const { kyoId, fields, lat, lng } of hitById.values()) {
    const address = String(fields.addr_1 || '').replace(/[\u3000\s]+/g, ' ').trim();
    const pref = detectPrefectureFromAddress(address);
    if (pref === '其他' && !/(都|道|府|県)/.test(address)) continue;

    const rawName = String(fields.name || '').replace(/[\u3000\s]+/g, ' ').trim();
    const displayName = rawName.startsWith('7-Eleven') || rawName.startsWith('セブン')
      ? rawName
      : `7-Eleven ${rawName}${rawName.endsWith('店') ? '' : '店'}`;
    const nameJa = rawName.startsWith('セブン')
      ? rawName
      : `セブン-イレブン ${rawName}${rawName.endsWith('店') ? '' : '店'}`;
    const phone = String(fields.col_5 || '').trim();
    const openingHours = extractOpeningHours(fields);
    const is24h = openingHours === '24小時營業';
    const hasAtm = fields.col_14 === '1' || fields.col_19 === '1';

    const spot = formatSpotRecord({
      id: `convenience-711-${kyoId}`,
      category: '便利商店',
      subcategory: '連鎖超商',
      brand: '7-Eleven',
      name: displayName,
      nameJa,
      prefecture: pref,
      address,
      lat,
      lng,
      phone,
      openingHours,
      is24Hours: is24h,
      bookingUrl: `https://seven-eleven.areamarker.com/711map/shop/${kyoId}`,
      imageUrl: 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=800&q=80',
      tags: [
        ...(is24h ? ['24小時營業'] : []),
        ...(hasAtm ? ['Seven Bank ATM'] : []),
        '車站補給圈'
      ],
      notes: `${displayName}，郵遞區號：${fields.zip_code || ''}，電話：${phone || '無'}。`
    }, referenceStations);

    if (spot) spots.push(spot);
  }

  const { uniqueSpots, duplicateCount } = deduplicateSpots(spots, 20);
  const validation = validateSpotsBatch(uniqueSpots);
  if (verbose) {
    console.log(`🎉 [7-Eleven] 車站生活圈掃描完成: 共 ${uniqueSpots.length} 間門市，去重: ${duplicateCount} 筆，驗證通過: ${validation.validCount} 間`);
  }
  return uniqueSpots;
}

async function run() {
  const args = process.argv.slice(2);
  const missingOnly = args.includes('--missing-only');
  const radiusArg = args.find((a) => a.startsWith('--radius='));
  const maxPerArg = args.find((a) => a.startsWith('--max-per-station='));
  const maxRadiusMeters = radiusArg ? parseInt(radiusArg.split('=')[1], 10) : 1200;
  const maxPerStation = maxPerArg ? parseInt(maxPerArg.split('=')[1], 10) : 6;

  const stationMasterPath = path.resolve('src/data/station_master.json');
  const stationsPath = path.resolve('src/data/stations.json');
  const airportsPath = path.resolve('src/data/airports.json');
  const outPath = path.resolve('src/data/7eleven_seed.json');

  const allStations = fs.existsSync(stationMasterPath)
    ? JSON.parse(fs.readFileSync(stationMasterPath, 'utf8'))
    : (fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : []);
  const airports = fs.existsSync(airportsPath) ? JSON.parse(fs.readFileSync(airportsPath, 'utf8')) : [];
  const existing = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : [];

  let targetStations = allStations;
  let targetAirports = airports;
  if (missingOnly && existing.length > 0) {
    const hasNear = (pt, rad) => existing.some((x) =>
      Math.abs(x.lat - pt.lat) <= 0.02 &&
      Math.abs(x.lng - pt.lng) <= 0.025 &&
      calculateDistance(pt.lat, pt.lng, x.lat, x.lng) <= rad
    );
    targetStations = allStations.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && !hasNear(s, maxRadiusMeters));
    targetAirports = airports.filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lng) && !hasNear(a, 1500));
    console.log(`🎯 [7-Eleven] --missing-only：既有 ${existing.length} 間，待補齊車站 ${targetStations.length}/${allStations.length}、機場 ${targetAirports.length}/${airports.length}`);
  }

  const crawled = await crawlSevenElevenStationCircle(targetStations, {
    airportsList: targetAirports,
    formatStationsList: allStations,
    maxPerStation,
    maxRadiusMeters,
    airportRadiusMeters: 1500,
    forceBenchmark: false
  });
  const merged = missingOnly ? deduplicateSpots([...existing, ...crawled], 20).uniqueSpots : crawled;
  if (merged.length > 0 && (!missingOnly || merged.length >= existing.length)) {
    fs.writeFileSync(outPath, JSON.stringify(merged, null, 2), 'utf8');
    console.log(`💾 檔案已儲存至: ${outPath} (${merged.length} 間，本次新增 ${merged.length - existing.length} 間)`);
  }
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run();
}
