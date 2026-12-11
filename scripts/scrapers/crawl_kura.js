/**
 * =========================================================================
 * 藏壽司 (Kura Sushi / くら寿司) 全國門市官方爬蟲腳本
 * =========================================================================
 * 資料來源: https://shop.kurasushi.co.jp/all
 * 涵蓋全日本 559 間藏壽司門市，自官方 HTML 解析 data-store JSON 屬性，
 * 取得完整門市名稱、都道府縣、官方門牌地址與電話，並自動匹配地理座標。
 */

import fs from 'fs';
import path from 'path';
import { fetchWithRetry, formatSpotRecord, detectPrefectureFromAddress } from './crawler_utils.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

// Fallback prefecture center coordinates for geocoding resilience
const PREF_CENTERS = {
  '北海道': [43.0642, 141.3469], '青森県': [40.8244, 140.74], '岩手県': [39.7036, 141.1527],
  '宮城県': [38.2682, 140.8694], '秋田県': [39.7186, 140.1024], '山形県': [38.2404, 140.3633],
  '福島県': [37.75, 140.4678], '茨城県': [36.3418, 140.4468], '栃木県': [36.5658, 139.8836],
  '群馬県': [36.3912, 139.0608], '埼玉県': [35.857, 139.649], '千葉県': [35.6051, 140.1233],
  '東京都': [35.6895, 139.6917], '神奈川県': [35.4475, 139.6423], '新潟県': [37.9026, 139.0232],
  '富山県': [36.6953, 137.2113], '石川県': [36.5947, 136.6256], '福井県': [36.0652, 136.2219],
  '山梨県': [35.6639, 138.5684], '長野県': [36.6513, 138.181], '岐阜県': [35.3912, 136.7223],
  '静岡県': [34.977, 138.3831], '愛知県': [35.1802, 136.9066], '三重県': [34.7303, 136.5086],
  '滋賀県': [35.0045, 135.8686], '京都府': [35.0211, 135.7556], '大阪府': [34.6863, 135.52],
  '兵庫県': [34.6913, 135.183], '奈良県': [34.6853, 135.8327], '和歌山県': [34.2261, 135.1675],
  '鳥取県': [35.5039, 134.2377], '島根県': [35.4723, 133.0505], '岡山県': [34.6618, 133.935],
  '広島県': [34.3966, 132.4596], '山口県': [34.1861, 131.4705], '徳島県': [34.0658, 134.5594],
  '香川県': [34.3401, 134.0434], '愛媛県': [33.8417, 132.7661], '高知県': [33.5597, 133.5311],
  '福岡県': [33.6064, 130.4183], '佐賀県': [33.2494, 130.2988], '長崎県': [32.7448, 129.8737],
  '熊本県': [32.7898, 130.7417], '大分県': [33.2382, 131.6126], '宮崎県': [31.9111, 131.4239],
  '鹿児島県': [31.5602, 130.5581], '沖縄県': [26.2124, 127.6809]
};

async function geocodeAddressWithGSI(address) {
  if (!address) return null;
  const cleanAddr = address
    .replace(/^〒\d{3}-\d{4}\s*/, '')
    .replace(/\s+/g, '')
    .trim();
  const candidates = [
    cleanAddr,
    cleanAddr.replace(/(B?\d+F|地下\d+階|\d+階).*$/i, '')
  ].filter(Boolean);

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
    } catch (_) {}
  }
  return null;
}

export async function crawlKuraSushi(stationsList = [], options = {}) {
  const { maxStores = 1000, verbose = true, skipGsi = Boolean(process.env.VITEST) } = options;
  if (verbose) console.log('🚀 [藏壽司] 開始抓取官方全日本門市清單 (shop.kurasushi.co.jp/all)...');

  const res = await fetchWithRetry('https://shop.kurasushi.co.jp/all', {}, 3, 15000);
  const html = await res.text();

  const regex = /data-store="([^"]+)"/g;
  const rawStores = [];
  let m;

  while ((m = regex.exec(html)) !== null) {
    try {
      const decoded = m[1].replace(/&quot;/g, '"');
      const storeObj = JSON.parse(decoded);
      rawStores.push(storeObj);
    } catch (_) {}
  }

  if (verbose) {
    console.log(`  ✓ 成功自官方頁面解析 ${rawStores.length} 間藏壽司門市，開始建置座標...`);
  }

  const allSpots = [];
  const limitToProcess = Math.min(rawStores.length, maxStores);
  const targetItems = rawStores.slice(0, limitToProcess);
  const BATCH_SIZE = 20;
  let gsiHits = 0;
  let fallbackHits = 0;

  for (let i = 0; i < targetItems.length; i += BATCH_SIZE) {
    const batch = targetItems.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map(async (item, batchIdx) => {
      const storeIdx = i + batchIdx;
      const rawName = item.name || '';
      const cleanStoreName = rawName.replace(/【[^】]+】/g, '').trim();
      const fullName = cleanStoreName.startsWith('くら寿司') ? cleanStoreName : `くら寿司 ${cleanStoreName}`;

      const pref = item.pref || item.address?.administrativeArea || '其他';
      const addressLines = Array.isArray(item.address?.addressLines) ? item.address.addressLines.join(' ') : (item.address?.addressLines || '');
      let fullAddress = `${pref} ${addressLines}`.trim();
      if (addressLines.startsWith(pref)) {
        fullAddress = addressLines;
      }

      const phone = item.phone || '';
      const storeId = `${storeIdx + 1}`;

      let coord = skipGsi ? null : await geocodeAddressWithGSI(fullAddress);
      if (coord) {
        gsiHits++;
      } else {
        const center = PREF_CENTERS[pref];
        if (!center) return;
        coord = { lat: center[0], lng: center[1] };
        fallbackHits++;
      }

      const spot = formatSpotRecord({
        id: `dining-kura-${storeId}`,
        category: '美食餐廳',
        subcategory: '壽司',
        brand: '藏壽司',
        name: fullName,
        nameJa: fullName,
        prefecture: pref,
        address: fullAddress,
        lat: coord.lat,
        lng: coord.lng,
        phone,
        bookingUrl: 'https://shop.kurasushi.co.jp/all',
        tags: ['無添加壽司', '扭蛋遊戲 (Bikkura Pon)', '抗菌壽司罩'],
        notes: `藏壽司 ${cleanStoreName}，地址：${fullAddress}，電話：${phone}。`
      }, stationsList);

      if (spot) allSpots.push(spot);
    }));

    if (verbose && ((i + BATCH_SIZE) % 100 === 0 || i + BATCH_SIZE >= targetItems.length)) {
      console.log(`  ✓ 地理編碼進度: ${Math.min(i + BATCH_SIZE, targetItems.length)} / ${targetItems.length} (GSI 精準定位: ${gsiHits}, Fallback: ${fallbackHits})`);
    }
  }

  const { uniqueSpots, duplicateCount } = deduplicateSpots(allSpots);
  const validation = validateSpotsBatch(uniqueSpots);

  if (verbose) {
    console.log(`🎉 [藏壽司] 抓取完成: 總計 ${uniqueSpots.length} 間門市，重複: ${duplicateCount} 筆，驗證通過: ${validation.validCount} 間`);
  }

  return uniqueSpots;
}

async function run() {
  const stationsPath = path.resolve('src/data/stations.json');
  const stations = fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : [];
  const spots = await crawlKuraSushi(stations);
  const outPath = path.resolve('src/data/kura_seed.json');
  fs.writeFileSync(outPath, JSON.stringify(spots, null, 2), 'utf8');
  console.log(`💾 檔案已儲存至: ${outPath} (${spots.length} 間)`);
  process.exit(0);
}

if (process.argv[1] && process.argv[1].endsWith('crawl_kura.js')) {
  run().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
