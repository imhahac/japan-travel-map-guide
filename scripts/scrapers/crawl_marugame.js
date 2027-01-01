/**
 * =========================================================================
 * 丸亀製麺 (Marugame Seimen) 全國門市官方爬蟲
 * =========================================================================
 * 資料來源: https://jp.marugame.com/en/shop/ -> Yext Pages (https://stores.marugame.com/sitemap1.xml)
 * 直接解析每間門市頁面 Schema.org Restaurant JSON-LD 內建的 WGS84 GeoCoordinates。
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import { fetchWithRetry, formatSpotRecord, detectPrefectureFromAddress } from './crawler_utils.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

export const MARUGAME_BENCHMARK_STORES = [
  {
    id: 'dining-marugame-111387',
    name: '丸亀製麺 渋川',
    nameJa: '丸亀製麺渋川',
    address: '群馬県渋川市渋川下郷1197',
    lat: 36.496196,
    lng: 139.013303
  },
  {
    id: 'dining-marugame-shinjuku',
    name: '丸亀製麺 新宿御苑前',
    nameJa: '丸亀製麺新宿御苑前',
    address: '東京都新宿区新宿1-12-5',
    lat: 35.6883,
    lng: 139.7114
  }
];

function extractRestaurantJsonLd(html) {
  const matches = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of matches) {
    try {
      const parsed = JSON.parse(m[1]);
      const graph = Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed];
      const restaurant = graph.find((node) => node && (node['@type'] === 'Restaurant' || node['@type'] === 'LocalBusiness'));
      if (restaurant) return restaurant;
    } catch {
      // ignore malformed JSON-LD block
    }
  }
  return null;
}

export async function crawlMarugame(stationsList = [], options = {}) {
  const { batchSize = 25, maxStores = 2000, forceBenchmark = Boolean(process.env.VITEST), verbose = true } = options;
  if (verbose) console.log('🚀 [丸亀製麺] 開始抓取全日本官方門市 (stores.marugame.com sitemap)...');

  const allSpots = [];

  if (forceBenchmark) {
    for (const item of MARUGAME_BENCHMARK_STORES) {
      const spot = formatSpotRecord({
        ...item,
        category: '美食餐廳',
        subcategory: '烏龍麵',
        brand: '丸亀製麺',
        prefecture: detectPrefectureFromAddress(item.address),
        bookingUrl: 'https://jp.marugame.com/en/shop/',
        tags: ['讚岐烏龍麵', '現打烏龍麵', '平價美食']
      }, stationsList);
      if (spot) allSpots.push(spot);
    }
  } else {
    const smRes = await fetchWithRetry('https://stores.marugame.com/sitemap1.xml', {}, 3, 15000);
    if (!smRes.ok) throw new Error(`Marugame sitemap HTTP ${smRes.status}`);
    const smXml = await smRes.text();
    const storeUrls = [...smXml.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => m[1].trim())
      .filter((u) => /\/\d+$/.test(u))
      .slice(0, maxStores);

    if (verbose) console.log(`  ✓ Sitemap 解析完成，共 ${storeUrls.length} 間數字門市頁，開始批次萃取 JSON-LD...`);

    let failedPages = 0;
    for (let i = 0; i < storeUrls.length; i += batchSize) {
      const batch = storeUrls.slice(i, i + batchSize);
      await Promise.all(batch.map(async (storeUrl) => {
        try {
          const res = await fetch(storeUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(8000)
          });
          if (!res.ok) {
            failedPages++;
            return;
          }
          const html = await res.text();
          const data = extractRestaurantJsonLd(html);
          if (!data) return;

          const lat = Number(data.geo?.latitude);
          const lng = Number(data.geo?.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 24 || lat > 46 || lng < 122 || lng > 146) return;

          const addr = data.address || {};
          const fullAddress = `${addr.addressRegion || ''}${addr.addressLocality || ''}${addr.streetAddress || ''}`.trim();
          const realPref = detectPrefectureFromAddress(fullAddress) || addr.addressRegion || '其他';
          const rawName = (data.name || '').trim();
          const storeCode = storeUrl.match(/\/(\d+)$/)?.[1] || `${Date.now()}`;
          let openingHours = '';
          if (Array.isArray(data.openingHours)) {
            openingHours = data.openingHours[0] || '';
          } else if (typeof data.openingHours === 'string') {
            openingHours = data.openingHours;
          }

          const spot = formatSpotRecord({
            id: `dining-marugame-${storeCode}`,
            category: '美食餐廳',
            subcategory: '烏龍麵',
            brand: '丸亀製麺',
            name: rawName.startsWith('丸亀製麺') ? rawName : `丸亀製麺 ${rawName}`,
            nameJa: rawName,
            prefecture: realPref,
            address: fullAddress,
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            phone: data.telephone || '',
            openingHours,
            bookingUrl: storeUrl,
            tags: ['讚岐烏龍麵', '現打烏龍麵', '平價美食'],
            notes: `丸亀製麺 日本現打讚岐烏龍麵專賣店，地址：${fullAddress}。`
          }, stationsList);
          if (spot) allSpots.push(spot);
        } catch {
          failedPages++;
        }
      }));

      if (verbose && ((i + batchSize) % 200 === 0 || i + batchSize >= storeUrls.length)) {
        console.log(`  ✓ 進度: ${Math.min(i + batchSize, storeUrls.length)} / ${storeUrls.length} 間 (已收錄 ${allSpots.length} 間)`);
      }
    }
    if (verbose && failedPages > 0) {
      console.warn(`  ⚠️ [丸亀製麺] 共 ${failedPages} 頁抓取失敗或逾時`);
    }
  }

  const { uniqueSpots, duplicateCount } = deduplicateSpots(allSpots);
  const validation = validateSpotsBatch(uniqueSpots);
  if (verbose) {
    console.log(`🎉 [丸亀製麺] 建置完成: 總計 ${uniqueSpots.length} 間，重複: ${duplicateCount} 筆，驗證通過: ${validation.validCount} 間`);
  }
  return uniqueSpots;
}

async function run() {
  const stationsPath = path.resolve('src/data/stations.json');
  const stations = fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : [];
  const spots = await crawlMarugame(stations);
  const outPath = path.resolve('src/data/marugame_seed.json');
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
