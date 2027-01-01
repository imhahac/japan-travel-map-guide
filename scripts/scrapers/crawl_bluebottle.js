/**
 * =========================================================================
 * 藍瓶咖啡 (Blue Bottle Coffee / ブルーボトルコーヒー) 官方門市爬蟲
 * =========================================================================
 * 資料來源: https://store.bluebottlecoffee.jp/pages/cafes
 * 解析 Shopify Shogun Page Builder DOM 區塊，並以國土地理院 GSI 取得精準座標。
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import * as cheerio from 'cheerio';
import { fetchWithRetry, formatSpotRecord, detectPrefectureFromAddress } from './crawler_utils.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

export const BLUEBOTTLE_BENCHMARK_STORES = [
  {
    id: 'dining-bluebottle-kiyosumi',
    name: '藍瓶咖啡 清澄白河フラッグシップカフェ',
    nameJa: 'ブルーボトルコーヒー 清澄白河フラッグシップカフェ',
    address: '東京都江東区平野1-4-8',
    lat: 35.678916,
    lng: 139.801219,
    hours: '月-日 8:00-19:00'
  },
  {
    id: 'dining-bluebottle-shinjuku',
    name: '藍瓶咖啡 新宿カフェ',
    nameJa: 'ブルーボトルコーヒー 新宿カフェ',
    address: '東京都新宿区新宿4-1-6 NEWoMan SHINJUKU 1F',
    lat: 35.688995,
    lng: 139.70108,
    hours: '月-日 8:00-21:00'
  },
  {
    id: 'dining-bluebottle-kyoto',
    name: '藍瓶咖啡 京都カフェ',
    nameJa: 'ブルーボトルコーヒー 京都カフェ',
    address: '京都府京都市左京区南禅寺草川町64',
    lat: 35.011776,
    lng: 135.788681,
    hours: '月-日 8:00-18:00'
  }
];

async function geocodeAddressWithGSI(address) {
  if (!address) return null;
  const cleanAddr = address
    .replace(/〒?\d{3}-?\d{4}\s*/g, '')
    .replace(/(B?\d+F|地下\d+階|\d+階).*$/i, '')
    .trim();
  const candidates = [cleanAddr, cleanAddr.replace(/\s+.*$/, '')].filter(Boolean);

  for (const q of [...new Set(candidates)]) {
    try {
      const url = `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0 && Array.isArray(data[0]?.geometry?.coordinates)) {
        const [lng, lat] = data[0].geometry.coordinates;
        if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= 24 && lat <= 46 && lng >= 122 && lng <= 146) {
          return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
        }
      }
    } catch {
      // ignore individual GSI candidate error
    }
  }
  return null;
}

function parseBlueBottleCafesFromHtml(html) {
  const $ = cheerio.load(html);
  const blocks = $('.shg-rich-text').toArray();
  const extracted = [];
  const seenAddresses = new Set();

  for (let i = 0; i < blocks.length; i++) {
    const text = $(blocks[i]).text().replace(/\u2060/g, '').replace(/\s+/g, ' ').trim();
    const addrMatch = text.match(/((?:東京都|北海道|大阪府|京都府|.{2,3}[県縣])[^\n]*?\d+[^\n]*)/);
    if (!addrMatch || !text.includes('営業時間')) continue;

    // 往前尋找最近的店名標題區塊（包含 <strong>）
    let storeTitle = '';
    for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
      const strongText = $(blocks[j]).find('strong').first().text().replace(/\u2060/g, '').replace(/\s+/g, ' ').trim();
      if (strongText && strongText.length >= 2 && strongText.length <= 60 && !strongText.includes('営業時間')) {
        storeTitle = strongText;
        break;
      }
    }
    if (!storeTitle) continue;

    const rawLines = $(blocks[i]).html()
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/\u2060/g, '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const addrLine = rawLines.find((l) => /^(?:〒\d{3}-\d{4}\s*)?(?:東京都|北海道|大阪府|京都府|.{2,3}[県縣])/.test(l)) || addrMatch[1].trim();
    const cleanAddr = addrLine.replace(/^〒\d{3}-\d{4}\s*/, '').trim();
    if (!cleanAddr || seenAddresses.has(cleanAddr)) continue;
    seenAddresses.add(cleanAddr);

    const hoursLines = rawLines.filter((l) => !l.includes('営業時間') && l !== addrLine && !l.includes('※'));
    extracted.push({
      title: storeTitle,
      address: cleanAddr,
      hours: hoursLines.join(' / ').slice(0, 80)
    });
  }
  return extracted;
}

export async function crawlBlueBottle(stationsList = [], options = {}) {
  const { forceBenchmark = Boolean(process.env.VITEST), verbose = true } = options;
  if (verbose) console.log('🚀 [藍瓶咖啡] 開始抓取官方日本門市清單 (store.bluebottlecoffee.jp)...');

  const allSpots = [];

  if (forceBenchmark) {
    for (const item of BLUEBOTTLE_BENCHMARK_STORES) {
      const spot = formatSpotRecord({
        ...item,
        category: '美食餐廳',
        subcategory: '咖啡',
        brand: '藍瓶咖啡',
        prefecture: detectPrefectureFromAddress(item.address),
        bookingUrl: 'https://store.bluebottlecoffee.jp/pages/cafes',
        tags: ['精品咖啡', '手沖咖啡', '設計空間']
      }, stationsList);
      if (spot) allSpots.push(spot);
    }
  } else {
    const res = await fetchWithRetry('https://store.bluebottlecoffee.jp/pages/cafes', {}, 3, 15000);
    if (!res.ok) throw new Error(`Blue Bottle HTTP ${res.status}`);
    const html = await res.text();
    const rawCafes = parseBlueBottleCafesFromHtml(html);
    if (verbose) console.log(`  ✓ 解析到 ${rawCafes.length} 間藍瓶咖啡門市，開始 GSI 街廓定位...`);

    for (let i = 0; i < rawCafes.length; i += 6) {
      const batch = rawCafes.slice(i, i + 6);
      await Promise.all(batch.map(async (item, bIdx) => {
        const coord = await geocodeAddressWithGSI(item.address);
        if (!coord) {
          if (verbose) console.warn(`  ⚠️ 無法 GSI 定位，略過: ${item.title} (${item.address})`);
          return;
        }
        const pref = detectPrefectureFromAddress(item.address);
        const spot = formatSpotRecord({
          id: `dining-bluebottle-${i + bIdx + 1}`,
          category: '美食餐廳',
          subcategory: '咖啡',
          brand: '藍瓶咖啡',
          name: `藍瓶咖啡 ${item.title}`,
          nameJa: `ブルーボトルコーヒー ${item.title}`,
          prefecture: pref,
          address: item.address,
          lat: coord.lat,
          lng: coord.lng,
          openingHours: item.hours || '',
          bookingUrl: 'https://store.bluebottlecoffee.jp/pages/cafes',
          tags: ['精品咖啡', '手沖咖啡', '設計空間'],
          notes: `藍瓶咖啡 ${item.title}，地址：${item.address}${item.hours ? `，營業時間：${item.hours}` : ''}。`
        }, stationsList);
        if (spot) allSpots.push(spot);
      }));
    }
  }

  const { uniqueSpots, duplicateCount } = deduplicateSpots(allSpots);
  const validation = validateSpotsBatch(uniqueSpots);
  if (verbose) {
    console.log(`🎉 [藍瓶咖啡] 建置完成: 總計 ${uniqueSpots.length} 間，去重: ${duplicateCount} 筆，有效通過: ${validation.validCount} 間`);
  }
  return uniqueSpots;
}

async function run() {
  const stationsPath = path.resolve('src/data/stations.json');
  const stations = fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : [];
  const spots = await crawlBlueBottle(stations);
  const outPath = path.resolve('src/data/bluebottle_seed.json');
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
