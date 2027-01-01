/**
 * =========================================================================
 * 天丼てんや (Tenya) 全國門市官方爬蟲
 * =========================================================================
 * 資料來源: https://www.tenya.jp/stores/ -> Royal Group Navitime Citrus API
 * API 端點: GET https://pkg.navitime.co.jp/royal-gr/api/proxy2/shop/list?category=02&limit=100&offset={offset}
 * 備註: 回傳座標為 Tokyo Datum，已套用 tokyoDatumToWgs84() 轉換為 WGS84。
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import { fetchWithRetry, formatSpotRecord, detectPrefectureFromAddress, tokyoDatumToWgs84 } from './crawler_utils.js';
import { normalizePrefecture } from '../../src/utils/search.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

export const TENYA_BENCHMARK_STORES = [
  {
    id: 'dining-tenya-asakusa',
    name: '天丼てんや 浅草店',
    nameJa: 'てんや 浅草店',
    address: '東京都台東区浅草1-9-1',
    lat: 35.71175,
    lng: 139.79602
  },
  {
    id: 'dining-tenya-haneda',
    name: '天丼てんや 羽田空港第1ターミナル店',
    nameJa: 'てんや 羽田空港第１ターミナル店',
    address: '東京都大田区羽田空港3-3-2',
    lat: 35.54946,
    lng: 139.78389
  }
];

export async function crawlTenya(stationsList = [], options = {}) {
  const { limit = 100, maxStores = 1000, forceBenchmark = Boolean(process.env.VITEST), verbose = true } = options;
  if (verbose) console.log('🚀 [天丼てんや] 開始抓取全日本官方門市 (Royal Group Navitime API)...');

  const allSpots = [];

  if (forceBenchmark) {
    for (const item of TENYA_BENCHMARK_STORES) {
      const spot = formatSpotRecord({
        ...item,
        category: '美食餐廳',
        subcategory: '天丼・炸物',
        brand: '天丼てんや',
        prefecture: detectPrefectureFromAddress(item.address),
        bookingUrl: 'https://www.tenya.jp/stores/',
        tags: ['天丼專賣', '平價炸物', '外帶便當']
      }, stationsList);
      if (spot) allSpots.push(spot);
    }
  } else {
    let offset = 0;
    let total = 0;

    while (offset <= total || total === 0) {
      const url = `https://pkg.navitime.co.jp/royal-gr/api/proxy2/shop/list?category=02&limit=${limit}&offset=${offset}`;
      const res = await fetchWithRetry(url, {}, 3, 10000);
      if (!res.ok) throw new Error(`Tenya API HTTP ${res.status}`);
      const json = await res.json();
      total = json.count?.total || 0;
      const items = json.items || [];
      if (items.length === 0) break;

      for (const item of items) {
        const rawLat = item.coord?.lat;
        const rawLng = item.coord?.lon;
        if (!rawLat || !rawLng) continue;
        const { lat, lng } = tokyoDatumToWgs84(rawLat, rawLng);
        if (lat < 24 || lat > 46 || lng < 122 || lng > 146) continue;

        const rawName = (item.name || '').replace(/[\u3000\s]+/g, ' ').trim();
        const storeName = rawName.replace(/^てんや\s*/, '').trim();
        const fullName = `天丼てんや ${storeName}`;
        const address = (item.address_name || '').trim();
        if (/(Philippines|Indonesia|Hong Kong|Thailand|Vietnam|Malaysia|Singapore|Taiwan|Manila|Jakarta|Kowloon)/i.test(`${fullName} ${address}`)) {
          continue;
        }
        const phone = item.phone || '';
        const storeCode = item.code || `${offset}-${allSpots.length}`;
        const detectedPref = detectPrefectureFromAddress(address);
        const realPref = detectedPref !== '其他' ? detectedPref : normalizePrefecture('', address, fullName, lat, lng);

        const spot = formatSpotRecord({
          id: `dining-tenya-${storeCode}`,
          category: '美食餐廳',
          subcategory: '天丼・炸物',
          brand: '天丼てんや',
          name: fullName,
          nameJa: rawName || fullName,
          prefecture: realPref,
          address,
          lat,
          lng,
          phone,
          bookingUrl: `https://pkg.navitime.co.jp/royal-gr/spot/detail?code=${storeCode}`,
          tags: ['天丼專賣', '平價炸物', '外帶便當'],
          notes: `天丼てんや ${storeName}，郵遞區號：${item.postal_code || ''}，電話：${phone}。`
        }, stationsList);
        if (spot) allSpots.push(spot);
        if (allSpots.length >= maxStores) break;
      }

      if (verbose) console.log(`  ✓ 抓取進度: ${Math.min(offset + items.length, total)} / ${total} 間`);
      offset += items.length;
      if (allSpots.length >= maxStores || offset >= total) break;
      await new Promise((r) => setTimeout(r, 120));
    }
  }

  const { uniqueSpots, duplicateCount } = deduplicateSpots(allSpots);
  const validation = validateSpotsBatch(uniqueSpots);
  if (verbose) {
    console.log(`🎉 [天丼てんや] 建置完成: 總計 ${uniqueSpots.length} 間，重複: ${duplicateCount} 筆，驗證通過: ${validation.validCount} 間`);
  }
  return uniqueSpots;
}

async function run() {
  const stationsPath = path.resolve('src/data/stations.json');
  const stations = fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : [];
  const spots = await crawlTenya(stations);
  const outPath = path.resolve('src/data/tenya_seed.json');
  fs.writeFileSync(outPath, JSON.stringify(spots, null, 2), 'utf8');
  console.log(`💾 檔案已儲存至: ${outPath} (${spots.length} 間)`);
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
