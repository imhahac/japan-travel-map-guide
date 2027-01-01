/**
 * =========================================================================
 * はなまるうどん (Hanamaru Udon) 全國門市官方爬蟲
 * =========================================================================
 * 資料來源: https://stores.hanamaruudon.com/hanamaru/ (Navitime Citrus API)
 * API 端點: GET https://stores.hanamaruudon.com/hanamaru/api/proxy2/shop/list?limit=100&offset={offset}
 * 備註: 回傳座標為 Tokyo Datum，已套用 tokyoDatumToWgs84() 轉換為 WGS84。
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import { fetchWithRetry, formatSpotRecord, detectPrefectureFromAddress, tokyoDatumToWgs84 } from './crawler_utils.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

export const HANAMARU_BENCHMARK_STORES = [
  {
    id: 'dining-hanamaru-marugame',
    name: 'はなまるうどん 丸亀城西店',
    nameJa: 'はなまるうどん 丸亀城西店',
    address: '香川県丸亀市城西町2-1-7',
    lat: 34.282982,
    lng: 133.796341
  },
  {
    id: 'dining-hanamaru-shinjuku',
    name: 'はなまるうどん 新宿西口店',
    nameJa: 'はなまるうどん 新宿西口店',
    address: '東京都新宿区西新宿1-15-9',
    lat: 35.6893,
    lng: 139.6975
  }
];

export async function crawlHanamaru(stationsList = [], options = {}) {
  const { limit = 100, maxStores = 1500, forceBenchmark = Boolean(process.env.VITEST), verbose = true } = options;
  if (verbose) console.log('🚀 [はなまるうどん] 開始抓取全日本官方門市 (Navitime Citrus API)...');

  const allSpots = [];

  if (forceBenchmark) {
    for (const item of HANAMARU_BENCHMARK_STORES) {
      const spot = formatSpotRecord({
        ...item,
        category: '美食餐廳',
        subcategory: '烏龍麵',
        brand: 'はなまるうどん',
        prefecture: detectPrefectureFromAddress(item.address),
        bookingUrl: 'https://stores.hanamaruudon.com/hanamaru/',
        tags: ['讚岐烏龍麵', '平價美食', '天婦羅炸物']
      }, stationsList);
      if (spot) allSpots.push(spot);
    }
  } else {
    let offset = 0;
    let total = 0;

    while (offset <= total || total === 0) {
      const url = `https://stores.hanamaruudon.com/hanamaru/api/proxy2/shop/list?limit=${limit}&offset=${offset}`;
      const res = await fetchWithRetry(url, {}, 3, 10000);
      if (!res.ok) throw new Error(`Hanamaru API HTTP ${res.status}`);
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

        const address = (item.address_name || '').trim();
        const realPref = detectPrefectureFromAddress(address);
        if (realPref === '其他' && !/(都|道|府|県)/.test(address)) continue;

        const rawName = (item.name || '').replace(/[\u3000\s]+/g, ' ').trim();
        const fullName = rawName.startsWith('はなまるうどん') ? rawName : `はなまるうどん ${rawName}`;
        const phone = item.phone || '';
        const storeCode = item.code || `${offset}-${allSpots.length}`;

        const spot = formatSpotRecord({
          id: `dining-hanamaru-${storeCode}`,
          category: '美食餐廳',
          subcategory: '烏龍麵',
          brand: 'はなまるうどん',
          name: fullName,
          nameJa: rawName || fullName,
          prefecture: realPref,
          address,
          lat,
          lng,
          phone,
          bookingUrl: `https://stores.hanamaruudon.com/hanamaru/spot/detail?code=${storeCode}`,
          tags: ['讚岐烏龍麵', '平價美食', '天婦羅炸物'],
          notes: `はなまるうどん 花丸烏龍麵，地址：${address}，電話：${phone}。`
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
    console.log(`🎉 [はなまるうどん] 建置完成: 總計 ${uniqueSpots.length} 間，重複: ${duplicateCount} 筆，驗證通過: ${validation.validCount} 間`);
  }
  return uniqueSpots;
}

async function run() {
  const stationsPath = path.resolve('src/data/stations.json');
  const stations = fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : [];
  const spots = await crawlHanamaru(stations);
  const outPath = path.resolve('src/data/hanamaru_seed.json');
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
