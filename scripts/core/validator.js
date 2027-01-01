/**
 * =========================================================================
 * 景點與商店資料 Schema 格式檢查器 (Data Validator Module)
 * =========================================================================
 * 驗證抓取與匯入之資料是否符合系統規範，防止資料格式缺漏或座標偏離。
 */

export const VALID_CATEGORIES = ['飯店', '購物藥妝', '美食餐廳', '便利商店', '米其林餐廳', 'Tabelog名店'];

// 日本國土經緯度邊界盒（含沖繩至北海道根室，對齊 datagenerate 與測試）
export const JAPAN_BOUNDS = {
  minLat: 24.0,
  maxLat: 46.0,
  minLng: 122.0,
  maxLng: 146.5
};

const DUPLICATE_PREF_REGEX = /(?:(北海道|東京都|大阪府|京都府|青森[県縣]|岩手[県縣]|宮城[県縣]|秋田[県縣]|山形[県縣]|福島[県縣]|茨城[県縣]|栃木[県縣]|群馬[県縣]|埼玉[県縣]|千葉[県縣]|神奈川[県縣]|新潟[県縣]|富山[県縣]|石川[県縣]|福井[県縣]|山梨[県縣]|長野[県縣]|岐阜[県縣]|静岡[県縣]|靜岡[県縣]|愛知[県縣]|三重[県縣]|滋賀[県縣]|兵庫[県縣]|奈良[県縣]|和歌山[県縣]|鳥取[県縣]|島根[県縣]|岡山[県縣]|広島[県縣]|廣島[県縣]|山口[県縣]|徳島[県縣]|德島[県縣]|香川[県縣]|愛媛[県縣]|高知[県縣]|福岡[県縣]|佐賀[県縣]|長崎[県縣]|熊本[県縣]|大分[県縣]|宮崎[県縣]|鹿児島[県縣]|鹿兒島[県縣]|沖縄[県縣]|沖繩[県縣])\s*\1|(?:沖繩縣\s*沖縄県|沖縄県\s*沖繩縣|廣島縣\s*広島県|靜岡縣\s*静岡県|德島縣\s*徳島県|鹿兒島縣\s*鹿児島県)|([都道府県縣])\2+)/;

/**
 * 驗證單筆景點/門市資料格式
 * @param {object} spot 門市資料物件
 * @returns {{isValid: boolean, errors: string[]}}
 */
export function validateSpot(spot) {
  const errors = [];

  if (!spot || typeof spot !== 'object') {
    return { isValid: false, errors: ['資料必須是有效的物件'] };
  }

  // 1. 必填欄位檢查
  if (!spot.name || typeof spot.name !== 'string' || !spot.name.trim()) {
    errors.push('名稱 (name) 為必填且不可為空');
  }

  if (!spot.category || !VALID_CATEGORIES.includes(spot.category)) {
    errors.push(`類別 (category) 必須是 [${VALID_CATEGORIES.join(', ')}] 之一，收到: ${spot.category}`);
  }

  if (!spot.brand || typeof spot.brand !== 'string' || !spot.brand.trim()) {
    errors.push('品牌 (brand) 為必填且不可為空');
  }

  if (!spot.address || typeof spot.address !== 'string' || !spot.address.trim()) {
    errors.push('地址 (address) 為必填且不可為空');
  } else if (DUPLICATE_PREF_REGEX.test(spot.address)) {
    errors.push(`地址含重複都道府縣字首: ${spot.address}`);
  }

  for (const urlField of ['bookingUrl', 'googleMapUrl', 'imageUrl', 'officialUrl']) {
    const val = spot[urlField];
    if (val && typeof val === 'string' && !/^https?:\/\//i.test(val.trim())) {
      errors.push(`${urlField} 僅允許 http(s) 網址，收到: ${val}`);
    }
  }

  // 2. 經緯度數值與日本邊界驗證
  const lat = Number(spot.lat);
  const lng = Number(spot.lng);

  if (isNaN(lat) || isNaN(lng)) {
    errors.push(`經緯度必須是有效數字，收到 lat: ${spot.lat}, lng: ${spot.lng}`);
  } else {
    if (lat < JAPAN_BOUNDS.minLat || lat > JAPAN_BOUNDS.maxLat) {
      errors.push(`緯度超出日本範圍 (${JAPAN_BOUNDS.minLat} ~ ${JAPAN_BOUNDS.maxLat})，收到: ${lat}`);
    }
    if (lng < JAPAN_BOUNDS.minLng || lng > JAPAN_BOUNDS.maxLng) {
      errors.push(`經度超出日本範圍 (${JAPAN_BOUNDS.minLng} ~ ${JAPAN_BOUNDS.maxLng})，收到: ${lng}`);
    }
  }

  // 3. 步行時間驗證（若有填寫必須 >= 0）
  if (spot.walkMinutes !== undefined && spot.walkMinutes !== null && spot.walkMinutes !== '') {
    const wm = Number(spot.walkMinutes);
    if (isNaN(wm) || wm < 0) {
      errors.push(`步行時間 (walkMinutes) 必須是 >= 0 之數字，收到: ${spot.walkMinutes}`);
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * 批次驗證資料集
 * @param {Array<object>} spots 
 * @returns {{validCount: number, invalidCount: number, invalidItems: Array<{item: object, errors: string[]}>}}
 */
export function validateSpotsBatch(spots) {
  if (!Array.isArray(spots)) {
    return { validCount: 0, invalidCount: 0, invalidItems: [] };
  }

  let validCount = 0;
  const invalidItems = [];

  for (const s of spots) {
    const res = validateSpot(s);
    if (res.isValid) {
      validCount++;
    } else {
      invalidItems.push({ item: s, errors: res.errors });
    }
  }

  return {
    validCount,
    invalidCount: invalidItems.length,
    invalidItems
  };
}

/**
 * 偵測單一品牌異常同點座標聚集（防止海外佔位座標或未校準群聚）
 * @param {Array<object>} spots
 * @param {number} threshold
 * @returns {Array<{brand: string, coordKey: string, count: number, sampleNames: string[]}>}
 */
import { isGarbageAddress } from './geocoder.js';

const HTML_LEAK_REGEX = /<(?:br|p|div|span|a|b|i|strong|em)\b[^>]*>|&(?:amp|nbsp|lt|gt|quot);/i;

/**
 * 偵測跨品牌異常同點座標聚集（排除同棟商場/大樓/百貨/車站，只通報 >= minDistinctAddresses 不同地址）
 * @param {Array<object>} spots
 * @param {number} threshold
 * @returns {Array<{coordKey: string, count: number, distinctAddresses: number, sampleItems: string[]}>}
 */
export function detectCrossBrandCentroidStacks(spots, threshold = 4) {
  if (!Array.isArray(spots)) return [];
  const buckets = new Map();
  const kanjiNumToAscii = (str) => {
    const digits = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
    return str
      .replace(/([二三四五六七八九])?十([一二三四五六七八九])?/g, (_, t, o) =>
        String((t ? digits[t] : 1) * 10 + (o ? digits[o] : 0))
      )
      .replace(/[一二三四五六七八九]/g, (c) => String(digits[c]));
  };

  const normCore = (addr = '') => {
    const cleaned = String(addr || '')
      .replace(/〒\s*\d{3}-?\d{4}\s*/g, '')
      .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/[−‐ー–—－]/g, '-')
      .replace(/曾/g, '曽')
      .replace(/丁目/g, '-')
      .replace(/番地?/g, '-')
      .replace(/号/g, '')
      .replace(/^(?:大阪府|京都府|東京都|北海道|.{2,3}県)/, '')
      .replace(/^[^郡]+郡/, '')
      .replace(/(?:\s+|^)(?:B?\d+F|\d+階).*$/i, '')
      .replace(/[\s\u3000]+/g, '')
      .replace(/(?:B?\d+F|\d+階).*$/i, '')
      .replace(/-+/g, '-');
    const normalized = kanjiNumToAscii(cleaned);
    // 優先擷取到「市/區/町/村＋町名＋番地數字」作為建築核心，忽略樓層與商場名稱差異
    const m = normalized.match(/^([^\d]{2,14}\d+(?:-\d+){0,2})/);
    return m ? m[1] : normalized.slice(0, 16);
  };

  for (const s of spots) {
    if (!s || typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    const coordKey = `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`;
    if (!buckets.has(coordKey)) buckets.set(coordKey, []);
    buckets.get(coordKey).push(s);
  }

  const alerts = [];
  for (const [coordKey, arr] of buckets.entries()) {
    if (arr.length < threshold) continue;
    // 若同點所有項目屬於同一品牌旗艦棟（如 Alpen TOKYO 1F-8F）或同一建築地址前綴，不算異常質心
    const uniqueBrands = new Set(arr.map((x) => x.brand));
    if (uniqueBrands.size === 1) continue;
    const cores = new Set(arr.map((x) => normCore(x.address)));
    if (cores.size >= threshold - 1 && cores.size >= 3) {
      alerts.push({
        coordKey,
        count: arr.length,
        distinctAddresses: cores.size,
        sampleItems: arr.slice(0, 5).map((x) => `${x.id}(${x.brand}:${x.name})`)
      });
    }
  }
  return alerts;
}

/**
 * 檢查地址與欄位是否存在商業品質缺陷（HTML 外洩、活動公告髒地址、粗精度座標）
 * @param {object} spot
 * @returns {string[]}
 */
export function getQualityWarnings(spot) {
  const warnings = [];
  if (!spot || typeof spot !== 'object') return warnings;
  if (spot.address && HTML_LEAK_REGEX.test(spot.address)) {
    warnings.push(`address 含 HTML 標籤或實體: ${spot.address}`);
  }
  if (spot.notes && HTML_LEAK_REGEX.test(spot.notes)) {
    warnings.push('notes 含 HTML 標籤或實體');
  }
  if (spot.address && isGarbageAddress(spot.address)) {
    warnings.push(`address 疑似非門牌髒字串: ${spot.address}`);
  }
  if (typeof spot.lat === 'number' && typeof spot.lng === 'number') {
    const ld = (String(spot.lat).split('.')[1] || '').length;
    const gd = (String(spot.lng).split('.')[1] || '').length;
    if (ld <= 3 && gd <= 3) {
      warnings.push(`座標精度過低 (<=3位小數): ${spot.lat},${spot.lng}`);
    }
  }
  return warnings;
}

export function detectCoordinateClusters(spots, threshold = 5) {
  if (!Array.isArray(spots)) return [];
  const clusters = new Map();

  for (const s of spots) {
    if (!s || typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    const brand = s.brand || '(unknown)';
    const coordKey = `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`;
    const mapKey = `${brand}::${coordKey}`;
    if (!clusters.has(mapKey)) {
      clusters.set(mapKey, { brand, coordKey, count: 0, sampleNames: [] });
    }
    const entry = clusters.get(mapKey);
    entry.count++;
    if (entry.sampleNames.length < 3) {
      entry.sampleNames.push(s.name || s.id || '');
    }
  }

  return Array.from(clusters.values()).filter(c => c.count >= threshold);
}
