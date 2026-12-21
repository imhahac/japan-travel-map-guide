/**
 * =========================================================================
 * Dormy Inn（多米飯店）& 御宿 野乃（Onyado Nono）日本全國門市官方爬蟲
 * =========================================================================
 * 資料來源：
 *   1. 官方清單頁：https://dormy-hotels.com/dormyinn/hotels/list/
 *   2. 官方單館頁：https://dormy-hotels.com/dormyinn/hotels/<slug>/
 * 品牌規則（依用戶核定拆分）：
 *   - `nono_*` 或標題含 `御宿 野乃` / `御宿野乃` -> `brand: '御宿野乃'`
 *   - 其餘 `ドーミーイン` / `PREMIUM` / `EXPRESS` / `ラビスタ` / `global cabin` -> `brand: 'Dormy Inn'`
 * 內建防護：
 *   - 排除海外分館（韓國首爾 `gangnam`、`insadong` 等非日本 `〒` 地址或非日本國土經緯度）
 *   - 排除 `閉館` / `休業` / `開業予定` 等非現役門市
 *   - Google Maps Embed `!2d!3d` 與國土地理院 GSI API 雙重交叉比對
 *   - `proximityThresholdMeters: 0` 保留相距極近之本館與 ANNEX 別館（例：札幌本館＋ANNEX）
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as cheerio from 'cheerio';
import {
  fetchWithRetry,
  formatSpotRecord,
  isValidJpCoord,
  geocodeAddressViaGsi,
  runPool,
  detectPrefectureFromAddress
} from './crawler_utils.js';
import { calculateDistance } from '../core/geo.js';
import { validateSpotsBatch } from '../core/validator.js';
import { deduplicateSpots } from '../core/dedupe.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const STATIONS_PATH = path.join(PROJECT_ROOT, 'src/data/stations.json');
const OUTPUT_PATH = path.join(PROJECT_ROOT, 'src/data/dormyinn_seed.json');

const CLOSED_OR_UPCOMING_REGEX = /(閉館|閉業|閉店|休業中|オープン予定|開業予定)/i;
const OVERSEAS_SLUGS = new Set(['gangnam', 'insadong']);

export function parseDormyListHtml(html = '') {
  const $ = cheerio.load(String(html || ''));
  const seen = new Set();
  const slugs = [];
  $('a[href*="/dormyinn/hotels/"]').each((_, el) => {
    const href = String($(el).attr('href') || '').trim();
    const m = href.match(/\/dormyinn\/hotels\/([a-z0-9_-]+)\/?$/i);
    if (!m) return;
    const slug = m[1].toLowerCase();
    if (slug === 'list' || OVERSEAS_SLUGS.has(slug) || seen.has(slug)) return;
    const cardText = $(el).closest('li, article, div[class*="hotel"]').text().replace(/\s+/g, ' ').trim();
    if (CLOSED_OR_UPCOMING_REGEX.test(cardText)) return;
    seen.add(slug);
    slugs.push(slug);
  });
  return slugs;
}

export function determineDormyBrand(slug = '', title = '') {
  if (/^nono_/i.test(slug) || /御宿\s*野乃/.test(title)) {
    return '御宿野乃';
  }
  return 'Dormy Inn';
}

export function parseDormyDetailHtml(html = '', slug = '') {
  const str = String(html || '');
  const $ = cheerio.load(str);
  const rawTitle = $('title')
    .text()
    .replace(/^【公式】/, '')
    .replace(/\s*[-－–—]\s*(?:最安値|最低価格保証).*$/, '')
    .replace(/\s*[｜|].*$/, '')
    .trim();

  const h1Text = $('h1').first().text().replace(/\s+/g, ' ').trim();
  const cleanName = rawTitle || h1Text || slug;

  const addrMatch = str.match(/〒\s*(\d{3}-\d{4})\s*([^<\n"']{6,110})/);
  const postalCode = addrMatch ? addrMatch[1] : '';
  const bodyAddr = addrMatch
    ? addrMatch[2]
        .replace(/\s*(?:TEL|FAX|ＴＥＬ|ＦＡＸ|電話|E-mail|メール)[\s：:].*$/i, '')
        .replace(/^(北海道|東京都|大阪府|京都府|[^県縣\s]{2,3}[県縣])\s+/g, '$1')
        .replace(/\s+/g, ' ')
        .trim()
    : '';
  const fullAddress = postalCode && bodyAddr ? `〒${postalCode} ${bodyAddr}` : '';

  // 從地址區塊之後或主要內容抓取電話，避免誤抓韓國國際線 header (+82-2-548-5489)
  const telAnchorMatch = str.match(/href=["']tel:\s*(0\d{1,4}-\d{1,4}-\d{3,4}|0\d{9,10})([^"']*)["']/i);
  const telTextMatch = str.match(/TEL[：:\s]+(0\d{1,4}-\d{1,4}-\d{3,4})/i);
  const phone = (telAnchorMatch ? telAnchorMatch[1] : telTextMatch ? telTextMatch[1] : '').trim();
  const phoneNote = telAnchorMatch && telAnchorMatch[2]
    ? telAnchorMatch[2].replace(/^[（(]|[）)]$/g, '').trim()
    : '';

  const llMatch = str.match(/!2d([0-9.-]+)!3d([0-9.-]+)/);
  let embedLat = null;
  let embedLng = null;
  if (llMatch) {
    const pLng = parseFloat(llMatch[1]);
    const pLat = parseFloat(llMatch[2]);
    if (isValidJpCoord(pLat, pLng)) {
      embedLat = Number(pLat.toFixed(6));
      embedLng = Number(pLng.toFixed(6));
    }
  }

  let imageUrl = '';
  const structuredImgMatch = str.match(/https?:\/\/dormy-hotels\.com\/static\/img\/hotels\/detail\/structured-data\/[^"'\s>]+\.(?:jpg|jpeg|png|webp)/i);
  if (structuredImgMatch) {
    imageUrl = structuredImgMatch[0];
  } else {
    const cmsImgMatches = [...str.matchAll(/https?:\/\/img\.dormy-hotels\.com\/static\/dmsimg\/media\/cms_v2\/[^"'\s>)]+\.(?:jpg|jpeg|png|webp)(?:\?[^"'\s>)]*)?/gi)];
    const candidateImgs = cmsImgMatches
      .map((m) => m[0])
      .filter((u) => !/(?:youtube|promo|campaign|loungelp|バナー|募集|580_330|580_7|580x330|dormys_|logo|icon|bnr|banner|w=640)/i.test(u));
    const validHero = candidateImgs.find((u) => /w=(?:1920|1600|1280|1200)/i.test(u)) || candidateImgs[0];
    if (validHero) {
      imageUrl = validHero.replace(/w=\d+/i, 'w=800').replace(/quality=\d+/i, 'quality=75');
    }
  }

  const hasOnsen = /天然温泉/.test(str);
  const hasPublicBath = hasOnsen || /大浴場/.test(str);
  const hasSauna = /サウナ/.test(str);
  const hasYona = /夜鳴きそば/.test(str);

  return {
    slug,
    brand: determineDormyBrand(slug, cleanName),
    name: cleanName,
    address: fullAddress,
    bodyAddr,
    phone,
    phoneNote,
    embedLat,
    embedLng,
    imageUrl,
    hasOnsen,
    hasPublicBath,
    hasSauna,
    hasYona
  };
}

export async function crawlDormyInn(stationsList = [], { verbose = true } = {}) {
  if (verbose) console.log('⏳ [Dormy Inn] Fetching https://dormy-hotels.com/dormyinn/hotels/list/ ...');
  const listRes = await fetchWithRetry('https://dormy-hotels.com/dormyinn/hotels/list/', {}, 3, 12000);
  const listHtml = await listRes.text();
  const slugs = parseDormyListHtml(listHtml);
  if (verbose) console.log(`📋 Discovered ${slugs.length} candidate Japan Dormy Inn / 御宿野乃 slugs.`);

  let gsiFallbackCount = 0;
  const resolved = await runPool(slugs, 8, async (slug) => {
    const pageUrl = `https://dormy-hotels.com/dormyinn/hotels/${slug}/`;
    const res = await fetchWithRetry(pageUrl, {}, 2, 10000).catch(() => null);
    if (!res || !res.ok) return null;
    const html = await res.text();
    const detail = parseDormyDetailHtml(html, slug);

    if (!detail.address || CLOSED_OR_UPCOMING_REGEX.test(detail.name)) return null;
    if (detectPrefectureFromAddress(detail.bodyAddr) === '其他') return null;

    let lat = detail.embedLat;
    let lng = detail.embedLng;
    const gsiCoord = await geocodeAddressViaGsi(detail.bodyAddr);

    if (isValidJpCoord(lat, lng) && gsiCoord) {
      const diffM = calculateDistance(lat, lng, gsiCoord.lat, gsiCoord.lng);
      if (diffM > 500) {
        lat = gsiCoord.lat;
        lng = gsiCoord.lng;
        gsiFallbackCount += 1;
      }
    } else if (!isValidJpCoord(lat, lng) && gsiCoord) {
      lat = gsiCoord.lat;
      lng = gsiCoord.lng;
      gsiFallbackCount += 1;
    }

    if (!isValidJpCoord(lat, lng)) return null;
    return { slug, detail, pageUrl, lat, lng, gsiCoord };
  });

  const candidates = resolved.filter(Boolean);
  // 偵測不同館別共用完全相同經緯度（例：博多祇園與博多キャナルシティ前共用中點）並以既得 GSI 座標精準拆開
  const coordBuckets = new Map();
  for (const item of candidates) {
    const key = `${item.lat.toFixed(5)},${item.lng.toFixed(5)}`;
    if (!coordBuckets.has(key)) coordBuckets.set(key, []);
    coordBuckets.get(key).push(item);
  }
  for (const group of coordBuckets.values()) {
    if (group.length < 2) continue;
    const distinctAddrs = new Set(group.map((x) => x.detail.address));
    if (distinctAddrs.size < 2) continue;
    for (const item of group) {
      if (item.gsiCoord && calculateDistance(item.lat, item.lng, item.gsiCoord.lat, item.gsiCoord.lng) > 50) {
        item.lat = item.gsiCoord.lat;
        item.lng = item.gsiCoord.lng;
        gsiFallbackCount += 1;
      }
    }
  }

  const nonNull = candidates.map(({ slug, detail, pageUrl, lat, lng }) => {
    // 嚴格對應 TRAVEL_FEATURES：依實測頁面結果賦予大浴場、天然溫泉、三溫暖與夜鳴きそば標籤
    const tags = ['連鎖飯店'];
    if (detail.hasPublicBath) tags.push('大浴場');
    if (detail.hasOnsen) tags.push('天然溫泉');
    if (detail.hasSauna) tags.push('三溫暖');
    if (detail.hasYona) tags.push('夜鳴きそば免費拉麵');

    const isNono = detail.brand === '御宿野乃';
    const featureParts = [];
    if (detail.hasPublicBath) {
      featureParts.push(`附設${detail.hasOnsen ? '天然溫泉' : ''}大浴場${detail.hasSauna ? '與三溫暖' : ''}`);
    }
    if (detail.hasYona) {
      featureParts.push('提供住客免費宵夜夜鳴きそば拉麵');
    }
    const baseNote = isNono
      ? `御宿 野乃（Dormy Inn 和風天然溫泉旗艦系列）：全館榻榻米風格${featureParts.length ? `、${featureParts.join('，')}` : ''}。`
      : `Dormy Inn 多米飯店（共立集團）${featureParts.length ? `：${featureParts.join('，')}` : ''}。`;
    const notes = detail.phoneNote ? `${baseNote} 電話備註：${detail.phoneNote}。` : baseNote;

    return formatSpotRecord(
      {
        id: `hotel-dormy-${slug}`,
        name: detail.name,
        nameJa: detail.name,
        category: '飯店',
        subcategory: '商務飯店',
        brand: detail.brand,
        address: detail.address,
        lat,
        lng,
        phone: detail.phone,
        officialUrl: pageUrl,
        imageUrl: detail.imageUrl,
        tags,
        notes
      },
      stationsList
    );
  }).filter(Boolean);
  const { uniqueSpots, duplicateCount } = deduplicateSpots(nonNull, { proximityThresholdMeters: 0 });
  const { invalidCount, invalidItems } = validateSpotsBatch(uniqueSpots);
  const invalidSet = new Set(invalidItems.map((entry) => entry.item));
  const validSpots = uniqueSpots.filter((spot) => !invalidSet.has(spot));

  if (verbose) {
    if (invalidCount > 0) {
      console.warn('⚠️ [Dormy Inn] 驗證淘汰明細 (前 3 筆):', invalidItems.slice(0, 3).map((x) => `${x.item?.id}: ${x.errors?.join(',')}`));
    }
    const nonoCount = validSpots.filter((s) => s.brand === '御宿野乃').length;
    const dormyCount = validSpots.filter((s) => s.brand === 'Dormy Inn').length;
    console.log(
      `✅ [Dormy Inn + 御宿野乃] 建置完成: 共 ${validSpots.length} 間（Dormy Inn ${dormyCount} + 御宿 野乃 ${nonoCount}；GSI 校正 ${gsiFallbackCount}，去重 ${duplicateCount}，驗證淘汰 ${invalidCount}）`
    );
  }
  return validSpots;
}

if (process.argv[1] && process.argv[1].endsWith('crawl_dormyinn.js')) {
  (async () => {
    const stations = fs.existsSync(STATIONS_PATH) ? JSON.parse(fs.readFileSync(STATIONS_PATH, 'utf8')) : [];
    const spots = await crawlDormyInn(stations, { verbose: true });
    fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(spots, null, 2)}\n`, 'utf8');
    console.log(`💾 Saved ${spots.length} spots to ${OUTPUT_PATH}`);
  })().catch((err) => {
    console.error('❌ crawl_dormyinn failed:', err);
    process.exit(1);
  });
}
