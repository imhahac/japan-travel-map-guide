/**
 * =========================================================================
 * Super Hotel（超級酒店 / スーパーホテル）日本全國門市官方爬蟲
 * =========================================================================
 * 資料來源：
 *   1. 官方目錄主資料庫：https://www.superhotel.co.jp/hotel_js.php
 *   2. 官方單館頁 JSON-LD (@type: "Hotel")：補齊郵遞區號、電話、照片與入住退房時間
 * 內建防護：
 *   - 排除海外店（越南、緬甸 `area_number >= 11` / `prefecture_number >= 48`）
 *   - 二次剔除 `is_release: true` 中仍帶「閉館／閉店／休業」字串之停業館（如大宮西口閉館）
 *   - 自動偵測並反轉 Super Hotel 官網 JSON-LD 寫反之經緯度（lat > 100 且 lng 在 20..50），
 *     並全數透過國土地理院 API (`msearch.gsi.go.jp`) 交叉驗證座標精度
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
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
const OUTPUT_PATH = path.join(PROJECT_ROOT, 'src/data/superhotel_seed.json');

const CLOSED_OR_UPCOMING_REGEX = /(閉館|閉業|閉店|休業中|開館予定|開業予定)/i;
// 嚴格比對僅簡體字常見字元（排除台日共用漢字如 駅、宮、浜、沢、超、県、鉄）
const SIMPLIFIED_ONLY_REGEX = /[级饭馆泽园冈东铁线国际场桥关广华阳楼层门厅县湾龙风电乐开长车书烟干导产仅亿价众优会伟传伤伦体余佣侦侧侨俩俭债倾偿储兑党兰兴养兽册写军农决况冻净凉凌减凤凭凯击划刘则刚创删别制剑剧劝办务动励劲劳势勋医协单卖卢却历厉压厌厕厢参双发变叙叠宫滨见贝货马鸟鱼汉头买号乐丽门风钏岛浅国云汤龟仓叶樱户温]/;

function cleanSuperHotelDisplayName(rawTw = '', rawJa = '', slug = '') {
  const cleanJa = String(rawJa || slug)
    .replace(/^スーパーホテル\s*/i, '')
    .replace(/\s*[-－–—]\s*天然温泉\s*[-－–—]?\s*$/i, '')
    .replace(/[\s\u3000]+/g, ' ')
    .replace(/[-－\s]+$/g, '')
    .trim();

  const cleanTw = String(rawTw || '')
    .replace(/^(?:Super\s*Hotel|超級酒店|超级酒店|超级饭店|スーパーホテル)\s*/i, '')
    .replace(/\s*(?:超級酒店|超级酒店|超级饭店)\s*/g, '')
    .replace(/\s*[-－–—]\s*天然温泉\s*[-－–—]?\s*$/i, '')
    .replace(/[\s\u3000]+/g, ' ')
    .replace(/^[-－・\s]+|[-－・\s]+$/g, '')
    .trim();

  if (!cleanTw || SIMPLIFIED_ONLY_REGEX.test(cleanTw)) {
    return cleanJa || slug;
  }
  return cleanTw;
}

function formatJapanesePhone(rawPhone = '') {
  const cleaned = String(rawPhone || '').trim();
  if (/^\d{4}\d{2}\d{4}$/.test(cleaned) && /^0749/.test(cleaned)) {
    return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 6)}-${cleaned.slice(6)}`;
  }
  return cleaned;
}

/**
 * 純靜態解析 `https://www.superhotel.co.jp/hotel_js.php` 內之 `let ret = {...}` JSON 物件
 * （不使用 node:vm 執行遠端腳本，避免 RCE 資安風險）
 */
export function parseSuperHotelScript(scriptText) {
  const src = String(scriptText || '');
  const marker = src.match(/(?:let|var|const)\s+ret\s*=\s*\{/);
  let objStart = marker ? marker.index + marker[0].length - 1 : -1;
  if (objStart === -1) {
    // 兼容單元測試 mock 之 `return { ... }` 形式
    const retMarker = src.match(/return\s*\{/);
    objStart = retMarker ? retMarker.index + retMarker[0].length - 1 : -1;
  }
  if (objStart === -1) return {};

  let depth = 0;
  let inStr = false;
  let quote = '';
  let esc = false;
  let objEnd = -1;
  for (let i = objStart; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === quote) inStr = false;
    } else if (ch === '"' || ch === "'") {
      inStr = true;
      quote = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        objEnd = i;
        break;
      }
    }
  }
  if (objEnd === -1) return {};

  const parsed = JSON.parse(src.slice(objStart, objEnd + 1));
  return parsed && typeof parsed === 'object' ? parsed : {};
}

export function isEligibleJapanSuperHotel(slug, item) {
  if (!item || item.is_release !== true) return false;
  if (Number(item.area_number) >= 11 || Number(item.prefecture_number) >= 48) return false;
  if (/^(hanoi|candle|yangon|thilawa|vietnam|myanmar)/i.test(String(slug || ''))) return false;
  const jaName = String(item.name?.ja || '');
  const jaAccess = String(item.access?.ja || '');
  const jaAddr = String(item.address?.ja || '');
  if (!jaAddr || detectPrefectureFromAddress(jaAddr) === '其他') return false;
  if (CLOSED_OR_UPCOMING_REGEX.test(`${jaName} ${jaAccess}`)) return false;
  return true;
}

/**
 * 自單館 HTML 尋找 `@type === 'Hotel'` 之 JSON-LD，並自動校正寫反之經緯度
 */
export function parseSuperHotelDetailHtml(html = '') {
  const out = {
    postalCode: '',
    telephone: '',
    imageUrl: '',
    lat: null,
    lng: null,
    openingHours: ''
  };

  const ldMatches = [...String(html || '').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1]);
      const candidates = Array.isArray(parsed) ? parsed : (Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed]);
      const hotelNode = candidates.find((n) => n && (n['@type'] === 'Hotel' || (Array.isArray(n['@type']) && n['@type'].includes('Hotel'))));
      if (!hotelNode) continue;

      if (hotelNode.address?.postalCode) {
        out.postalCode = String(hotelNode.address.postalCode).replace(/^〒/, '').trim();
      }
      if (hotelNode.telephone) {
        out.telephone = String(hotelNode.telephone).trim();
      }
      if (hotelNode.image) {
        const imgs = Array.isArray(hotelNode.image) ? hotelNode.image : [hotelNode.image];
        const firstHttps = imgs.find((u) => /^https?:\/\//i.test(String(u || '')));
        if (firstHttps) out.imageUrl = firstHttps;
      }

      const rawLat = parseFloat(hotelNode.geo?.latitude);
      const rawLng = parseFloat(hotelNode.geo?.longitude);
      if (Number.isFinite(rawLat) && Number.isFinite(rawLng)) {
        // Super Hotel 官網 JSON-LD 將緯度與經度寫反（lat ~ 130..145, lng ~ 24..45）
        if (rawLat > 100 && rawLng >= 20 && rawLng <= 50) {
          if (isValidJpCoord(rawLng, rawLat)) {
            out.lat = Number(rawLng.toFixed(6));
            out.lng = Number(rawLat.toFixed(6));
          }
        } else if (isValidJpCoord(rawLat, rawLng)) {
          out.lat = Number(rawLat.toFixed(6));
          out.lng = Number(rawLng.toFixed(6));
        }
      }

      const spec = Array.isArray(hotelNode.openingHoursSpecification)
        ? hotelNode.openingHoursSpecification[0]
        : hotelNode.openingHoursSpecification;
      if (spec?.opens && spec?.closes) {
        out.openingHours = `Check-in ${spec.opens} / Check-out ${spec.closes}`;
      }
      break;
    } catch {
      // ignore invalid JSON-LD block
    }
  }

  if (!out.postalCode) {
    const zipM = String(html || '').match(/〒\s*(\d{3}-\d{4})/);
    if (zipM) out.postalCode = zipM[1];
  }
  if (!out.telephone) {
    const telM = String(html || '').match(/href=["']tel:\s*(0\d{1,4}[-－−‐ー–—]\d{1,4}[-－−‐ー–—]\d{3,4}|0\d{9,10})/i);
    if (telM) out.telephone = formatJapanesePhone(telM[1]);
  } else {
    out.telephone = formatJapanesePhone(out.telephone);
  }

  return out;
}

export async function crawlSuperHotel(stationsList = [], { verbose = true } = {}) {
  if (verbose) console.log('⏳ [Super Hotel] Fetching https://www.superhotel.co.jp/hotel_js.php ...');
  const dbRes = await fetchWithRetry('https://www.superhotel.co.jp/hotel_js.php', {}, 3, 12000);
  const dbText = await dbRes.text();
  const rawMap = parseSuperHotelScript(dbText);

  const eligibleEntries = Object.entries(rawMap).filter(([slug, item]) => isEligibleJapanSuperHotel(slug, item));
  if (verbose) {
    console.log(`📋 Total entries: ${Object.keys(rawMap).length}, eligible Japan hotels: ${eligibleEntries.length}`);
  }

  let gsiFallbackCount = 0;
  const resolved = await runPool(eligibleEntries, 8, async ([slug, item]) => {
    const pageUrl = item.url?.ja || `https://www.superhotel.co.jp/s_hotels/${slug}/`;
    const detailRes = await fetchWithRetry(pageUrl, {}, 2, 9000).catch(() => null);
    const detailHtml = detailRes && detailRes.ok ? await detailRes.text() : '';
    if (detailHtml && CLOSED_OR_UPCOMING_REGEX.test(detailHtml.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '')) {
      return null;
    }

    const detail = parseSuperHotelDetailHtml(detailHtml);
    const jaAddr = String(item.address?.ja || '').replace(/[\s\u3000]+/g, ' ').trim();
    const gsiCoord = await geocodeAddressViaGsi(jaAddr);

    let lat = detail.lat;
    let lng = detail.lng;
    if (isValidJpCoord(lat, lng) && gsiCoord) {
      const diffM = calculateDistance(lat, lng, gsiCoord.lat, gsiCoord.lng);
      if (diffM > 150) {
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

    const twName = cleanSuperHotelDisplayName(item.name?.tw, item.name?.ja, slug);
    const jaName = String(item.name?.ja || slug).replace(/^スーパーホテル\s*/i, '').trim();
    const fullPostalAddr = detail.postalCode ? `〒${detail.postalCode} ${jaAddr}` : jaAddr;

    // 嚴格對應 TRAVEL_FEATURES 正則：必須含 '免費早餐'，若有大浴場/溫泉必須含 '大浴場'
    const tags = ['連鎖飯店', '免費早餐'];
    const spaLabel = String(item.facility_label?.spa?.ja || '');
    if (item.facility?.spa || /温泉|大浴場/.test(spaLabel)) {
      tags.push('大浴場');
      if (/天然温泉|温泉/.test(spaLabel) || item.facility?.spa === 'spa') {
        tags.push('天然溫泉');
      }
    }
    if (item.facility?.bar) {
      tags.push('Welcome Bar');
    }

    const accessTw = String(item.access?.tw || item.access?.ja || '')
      .replace(/[。．.\s]+$/g, '')
      .trim();
    const notesParts = ['Super Hotel 超級酒店：提供免費健康早餐與環保安心住宿'];
    if (tags.includes('天然溫泉')) notesParts.push('附設天然溫泉大浴場');
    if (tags.includes('Welcome Bar')) notesParts.push('提供免費 Welcome Bar 飲品服務');
    if (accessTw) notesParts.push(`官網交通：${accessTw}`);

    return formatSpotRecord(
      {
        id: `hotel-superhotel-${slug}`,
        name: `Super Hotel ${twName}`,
        nameJa: `スーパーホテル${jaName}`,
        category: '飯店',
        subcategory: '商務飯店',
        brand: 'Super Hotel',
        address: fullPostalAddr,
        lat,
        lng,
        phone: detail.telephone,
        openingHours: detail.openingHours,
        officialUrl: pageUrl,
        imageUrl: detail.imageUrl,
        tags,
        notes: `${notesParts.join('；')}。`
      },
      stationsList
    );
  });

  const nonNull = resolved.filter(Boolean);
  const { uniqueSpots, duplicateCount } = deduplicateSpots(nonNull, { proximityThresholdMeters: 0 });
  const { invalidCount, invalidItems } = validateSpotsBatch(uniqueSpots);
  const invalidSet = new Set(invalidItems.map((entry) => entry.item));
  const validSpots = uniqueSpots.filter((spot) => !invalidSet.has(spot));

  if (verbose) {
    if (invalidCount > 0) {
      console.warn('⚠️ [Super Hotel] 驗證淘汰明細 (前 3 筆):', invalidItems.slice(0, 3).map((x) => `${x.item?.id}: ${x.errors?.join(',')}`));
    }
    console.log(
      `✅ [Super Hotel] 建置完成: ${validSpots.length} 間 (GSI 校正 ${gsiFallbackCount} 間，去重 ${duplicateCount}，驗證淘汰 ${invalidCount})`
    );
  }
  return validSpots;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    const stations = fs.existsSync(STATIONS_PATH) ? JSON.parse(fs.readFileSync(STATIONS_PATH, 'utf8')) : [];
    const spots = await crawlSuperHotel(stations, { verbose: true });
    fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(spots, null, 2)}\n`, 'utf8');
    console.log(`💾 Saved ${spots.length} spots to ${OUTPUT_PATH}`);
  })().catch((err) => {
    console.error('❌ crawl_superhotel failed:', err);
    process.exit(1);
  });
}
