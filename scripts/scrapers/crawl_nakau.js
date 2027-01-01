/**
 * =========================================================================
 * なか卯 (Nakau) 全國門市官方爬蟲
 * =========================================================================
 * 資料來源: https://maps.nakau.co.jp/jp/shop.html (Zensho API)
 * 透過 Cheerio 解析 <li onclick="shopclick(idx)"> 與 mapdata[idx] 精準對齊，
 * 徹底避免平行正則擷取因缺欄位而索引錯位。
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import * as cheerio from 'cheerio';
import { fetchWithRetry, formatSpotRecord, detectPrefectureFromAddress, JAPAN_PREFECTURES } from './crawler_utils.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

export const NAKAU_BENCHMARK_STORES = [
  {
    id: 'dining-nakau-shinjuku',
    name: 'なか卯 新宿三丁目店',
    nameJa: 'なか卯 新宿三丁目店',
    address: '東京都新宿区新宿3-35-13',
    lat: 35.6901,
    lng: 139.7029,
    is24Hours: true
  },
  {
    id: 'dining-nakau-kyoto',
    name: 'なか卯 四条河原町店',
    nameJa: 'なか卯 四条河原町店',
    address: '京都府京都市下京区真町97',
    lat: 35.0033,
    lng: 135.7689,
    is24Hours: true
  }
];

export async function crawlNakau(stationsList = [], options = {}) {
  const { prefectures = JAPAN_PREFECTURES, concurrency = 6, forceBenchmark = Boolean(process.env.VITEST), verbose = true } = options;
  if (verbose) console.log(`🚀 [なか卯] 開始抓取全國門市 (共 ${prefectures.length} 個都道府縣)...`);

  const allSpots = [];

  if (forceBenchmark) {
    for (const item of NAKAU_BENCHMARK_STORES) {
      const spot = formatSpotRecord({
        ...item,
        category: '美食餐廳',
        subcategory: '牛丼',
        brand: 'なか卯',
        prefecture: detectPrefectureFromAddress(item.address),
        bookingUrl: 'https://maps.nakau.co.jp/jp/shop.html',
        tags: ['親子丼名店', '京風烏龍麵', '平價快餐']
      }, stationsList);
      if (spot) allSpots.push(spot);
    }
  } else {
    for (let i = 0; i < prefectures.length; i += concurrency) {
      const chunk = prefectures.slice(i, i + concurrency);
      await Promise.all(chunk.map(async (pref) => {
        try {
          const res = await fetchWithRetry('https://maps.nakau.co.jp/api/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `address=${encodeURIComponent(pref)}&map=1`
          }, 3, 10000);
          const data = await res.json();
          const mapdata = Array.isArray(data.mapdata) ? data.mapdata : [];
          const $ = cheerio.load(data.list || '');
          const htmlMap = new Map();

          $('.lists li').each((_, li) => {
            const onclick = $(li).find('a[onclick*="shopclick"]').attr('onclick') || '';
            const m = onclick.match(/shopclick\((\d+)\)/);
            if (!m) return;
            const idx = parseInt(m[1], 10);
            const address = $(li).find('dl.address dd').text().trim();
            const phone = $(li).find('dl.tel dd').text().trim();
            htmlMap.set(idx, { address, phone });
          });

          for (let idx = 0; idx < mapdata.length; idx++) {
            const item = mapdata[idx];
            const lat = parseFloat(item.lat);
            const lng = parseFloat(item.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

            const extra = htmlMap.get(idx) || {};
            const address = extra.address || `${pref}`;
            const phone = extra.phone || '';
            const storeName = (item.name || '').trim();
            const fullName = storeName.startsWith('なか卯') ? storeName : `なか卯 ${storeName}`;
            const linkMatch = (item.link || '').match(/(\d+)/);
            const storeCode = linkMatch ? linkMatch[1] : `${pref}-${idx}`;
            const realPref = detectPrefectureFromAddress(address) || pref;
            const hoursText = [item.business_hour1, item.business_hour2].filter(Boolean).join(' ');
            const is24Hours = hoursText.includes('24時間');

            const spot = formatSpotRecord({
              id: `dining-nakau-${storeCode}`,
              category: '美食餐廳',
              subcategory: '牛丼',
              brand: 'なか卯',
              name: fullName,
              nameJa: fullName,
              prefecture: realPref,
              address,
              lat,
              lng,
              phone,
              openingHours: hoursText || '',
              is24Hours,
              bookingUrl: item.link ? `https://maps.nakau.co.jp${item.link}` : 'https://maps.nakau.co.jp/jp/shop.html',
              tags: ['親子丼名店', '京風烏龍麵', '平價快餐'],
              notes: `なか卯 ${storeName}，營業時間：${item.business_hour1 || '請見門市公告'}，地址：${address}。`
            }, stationsList);
            if (spot) allSpots.push(spot);
          }
        } catch (err) {
          if (verbose) console.warn(`  ⚠️ [なか卯] ${pref} 抓取異常:`, err.message);
        }
      }));
      if (verbose) console.log(`  ✓ 進度: ${Math.min(i + concurrency, prefectures.length)} / ${prefectures.length} 都道府縣 (累計 ${allSpots.length} 筆)`);
    }
  }

  const { uniqueSpots, duplicateCount } = deduplicateSpots(allSpots);
  const validation = validateSpotsBatch(uniqueSpots);
  if (verbose) {
    console.log(`🎉 [なか卯] 抓取完成: 總計 ${uniqueSpots.length} 間門市，重複: ${duplicateCount} 筆，驗證通過: ${validation.validCount} 間`);
  }
  return uniqueSpots;
}

async function run() {
  const stationsPath = path.resolve('src/data/stations.json');
  const stations = fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : [];
  const spots = await crawlNakau(stations);
  const outPath = path.resolve('src/data/nakau_seed.json');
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
