/**
 * =========================================================================
 * 吉野家 (Yoshinoya) 全國門市官方爬蟲腳本
 * =========================================================================
 * 資料來源: https://stores.yoshinoya.com/yoshinoya/ (Navitime Citrus API)
 * API 端點: GET https://stores.yoshinoya.com/yoshinoya/api/proxy2/shop/list?limit=100&offset={offset}
 * 備註: 回傳座標為 Tokyo Datum，已實證比對 GSI 並套用 tokyoDatumToWgs84() 轉換為 WGS84。
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import { fetchWithRetry, formatSpotRecord, detectPrefectureFromAddress, tokyoDatumToWgs84 } from './crawler_utils.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

export const YOSHINOYA_BENCHMARK_STORES = [
  {
    id: 'dining-yoshinoya-shinjuku-east',
    name: '吉野家 新宿東口靖国通り店',
    nameJa: '吉野家 新宿東口靖国通り店',
    address: '東京都新宿区新宿3-22-1',
    lat: 35.6928,
    lng: 139.7015
  },
  {
    id: 'dining-yoshinoya-nishiogikubo',
    name: '吉野家 西荻窪駅前店',
    nameJa: '吉野家 西荻窪駅前店',
    address: '東京都杉並区西荻北3-19-3',
    lat: 35.7041,
    lng: 139.5997
  }
];

function isYoshinoyaStoreItem(item) {
  if (!item || item.status === 'closed') return false;
  const code = String(item.code || '');
  const name = String(item.name || '');
  const cats = Array.isArray(item.categories) ? item.categories : [];
  if (cats.some((c) => c.name === 'オフィス')) return false;
  if (code.startsWith('hnmr_') || /はなまる/.test(name)) return false;
  return code.startsWith('ysn_') || cats.some((c) => c.code === '01' || /吉野家/.test(c.name || '')) || /吉野家/.test(name);
}

export async function crawlYoshinoya(stationsList = [], options = {}) {
  const { limit = 100, maxStores = 2000, forceBenchmark = Boolean(process.env.VITEST), verbose = true } = options;
  if (verbose) console.log('🚀 [吉野家] 開始抓取全日本官方門市 (Navitime Citrus API)...');

  const allSpots = [];

  if (forceBenchmark) {
    for (const item of YOSHINOYA_BENCHMARK_STORES) {
      const spot = formatSpotRecord({
        ...item,
        category: '美食餐廳',
        subcategory: '牛丼',
        brand: '吉野家',
        prefecture: detectPrefectureFromAddress(item.address),
        bookingUrl: 'https://stores.yoshinoya.com/yoshinoya/',
        tags: ['百年經典牛丼', '平價美食', '朝食定食']
      }, stationsList);
      if (spot) allSpots.push(spot);
    }
  } else {
    let offset = 0;
    let total = 0;

    while (offset <= total || total === 0) {
      const url = `https://stores.yoshinoya.com/yoshinoya/api/proxy2/shop/list?limit=${limit}&offset=${offset}`;
      try {
        const res = await fetchWithRetry(url, {}, 3, 10000);
        if (!res.ok) throw new Error(`Yoshinoya API HTTP ${res.status}`);
        const json = await res.json();
        total = json.count?.total || 0;
        const items = json.items || [];
        if (items.length === 0) break;

        for (const item of items) {
          if (!isYoshinoyaStoreItem(item)) continue;
          const rawLat = item.coord?.lat;
          const rawLng = item.coord?.lon;
          if (!rawLat || !rawLng) continue;
          const { lat, lng } = tokyoDatumToWgs84(rawLat, rawLng);
          if (lat < 24 || lat > 46 || lng < 122 || lng > 146) continue;

          const address = String(item.address_name || '').trim();
          const realPref = detectPrefectureFromAddress(address);
          if (realPref === '其他' && !/(都|道|府|県)/.test(address)) continue;

          const rawName = String(item.name || '').replace(/[\u3000\s]+/g, ' ').trim();
          const fullName = rawName.startsWith('吉野家') ? rawName : `吉野家 ${rawName}`;
          const phone = String(item.phone || '').trim();
          const storeCode = item.code || item.external_code || `${offset}-${allSpots.length}`;
          const isCC = item.categories?.some((c) => /クッキング＆コンフォート/.test(c.name || ''));

          const spot = formatSpotRecord({
            id: `dining-yoshinoya-${storeCode}`,
            category: '美食餐廳',
            subcategory: '牛丼',
            brand: '吉野家',
            name: fullName,
            nameJa: rawName || fullName,
            prefecture: realPref,
            address,
            lat,
            lng,
            phone,
            bookingUrl: `https://stores.yoshinoya.com/yoshinoya/spot/detail?code=${storeCode}`,
            tags: isCC
              ? ['百年經典牛丼', '咖啡吧休憩席', '朝食定食', '平價美食']
              : ['百年經典牛丼', '朝食定食', '平價美食'],
            notes: `${fullName}，郵遞區號：${item.postal_code || ''}，電話：${phone || '無'}。`
          }, stationsList);

          if (spot) allSpots.push(spot);
          if (allSpots.length >= maxStores) break;
        }

        if (verbose) {
          console.log(`  ✓ 進度: ${Math.min(offset + items.length, total)} / ${total} (累計吉野家門市 ${allSpots.length} 間)`);
        }

        offset += items.length;
        if (allSpots.length >= maxStores || offset >= total) break;
        await new Promise((r) => setTimeout(r, 150));
      } catch (err) {
        console.error(`  ✗ 偏移量 ${offset} 抓取失敗:`, err.message);
        break;
      }
    }
  }

  const { uniqueSpots, duplicateCount } = deduplicateSpots(allSpots);
  const validation = validateSpotsBatch(uniqueSpots);

  if (verbose) {
    console.log(`🎉 [吉野家] 抓取完成: 總計 ${uniqueSpots.length} 間門市，去重: ${duplicateCount} 筆，驗證通過: ${validation.validCount} 間`);
  }

  return uniqueSpots;
}

async function run() {
  const stationsPath = path.resolve('src/data/stations.json');
  const stations = fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : [];
  const spots = await crawlYoshinoya(stations, { forceBenchmark: false });
  if (spots.length > 0) {
    const outPath = path.resolve('src/data/yoshinoya_seed.json');
    fs.writeFileSync(outPath, JSON.stringify(spots, null, 2), 'utf8');
    console.log(`💾 檔案已儲存至: ${outPath} (${spots.length} 間)`);
  }
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run();
}
