/**
 * =========================================================================
 * 爬蟲共用工具模組 (Crawler Utilities & Unified Formatter)
 * =========================================================================
 * 提供 47 都道府縣清單、區域判定、網路請求重試、車站配對與標準門市物件格式化。
 */

import { findNearestStation } from '../core/geo.js';
import { JAPAN_BOUNDS } from '../core/validator.js';
import { normalizeOpeningHoursText, extractHoursFromLegacyNotes } from '../core/enrichment_merger.js';

export const JAPAN_PREFECTURES = [
  '北海道',
  '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県',
  '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県',
  '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県',
  '鳥取県', '島根県', '岡山県', '広島県', '山口県',
  '徳島県', '香川県', '愛媛県', '高知県',
  '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'
];

export function getRegionByPrefecture(pref = '') {
  if (pref.includes('北海道')) return '北海道';
  if (/青森|岩手|宮城|秋田|山形|福島/.test(pref)) return '東北';
  if (/東京|神奈川|埼玉|千葉|茨城|栃木|群馬/.test(pref)) return '關東';
  if (/山梨|長野|新潟|富山|石川|福井|岐阜|静岡|愛知/.test(pref)) return '中部';
  if (/京都|大阪|兵庫|滋賀|奈良|和歌山|三重/.test(pref)) return '關西';
  if (/鳥取|島根|岡山|広島|山口/.test(pref)) return '中國';
  if (/徳島|香川|愛媛|高知/.test(pref)) return '四國';
  if (/福岡|佐賀|長崎|熊本|大分|宮崎|鹿児島/.test(pref)) return '九州';
  if (pref.includes('沖縄')) return '沖繩';
  return '其他';
}

export function detectPrefectureFromAddress(address = '') {
  for (const p of JAPAN_PREFECTURES) {
    if (address.includes(p) || address.startsWith(p.replace(/[県府道]$/, ''))) {
      return p;
    }
  }
  return '其他';
}

export async function fetchWithRetry(url, options = {}, maxRetries = 3, timeoutMs = 8000) {
  let attempt = 0;
  while (attempt < maxRetries) {
    attempt++;
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          ...(options.headers || {})
        }
      });
      if (res.ok) return res;
      if (res.status === 404) return res; // Do not retry 404
      console.warn(`[fetchWithRetry] HTTP ${res.status} on ${url}, attempt ${attempt}/${maxRetries}`);
    } catch (err) {
      console.warn(`[fetchWithRetry] Network error (${err.message}) on ${url}, attempt ${attempt}/${maxRetries}`);
    }
    if (attempt < maxRetries) {
      await new Promise(r => setTimeout(r, 400 * attempt));
    }
  }
  throw new Error(`Failed to fetch ${url} after ${maxRetries} attempts`);
}


export function isValidJpCoord(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= JAPAN_BOUNDS.minLat &&
    lat <= JAPAN_BOUNDS.maxLat &&
    lng >= JAPAN_BOUNDS.minLng &&
    lng <= JAPAN_BOUNDS.maxLng
  );
}

import { geocodeGsiStrict } from '../core/geocoder.js';

export async function geocodeAddressViaGsi(address = '', options = {}) {
  const res = await geocodeGsiStrict(address, { minPrecision: options.minPrecision || 'block', timeoutMs: 8000 });
  if (!res) return null;
  return { lat: res.lat, lng: res.lng, coordSource: res.coordSource, coordPrecision: res.coordPrecision, matchedTitle: res.matchedTitle };
}

export async function runPool(items, concurrency, fn) {
  const results = [];
  let idx = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (idx < items.length) {
      const i = idx++;
      try {
        results[i] = await fn(items[i], i);
      } catch (err) {
        results[i] = null;
        console.warn('[runPool error]', err.message);
      }
    }
  });
  await Promise.all(workers);
  return results;
}

export function formatSpotRecord(raw, stationsList = []) {
  const lat = typeof raw.lat === 'number' ? raw.lat : parseFloat(raw.lat);
  const lng = typeof raw.lng === 'number' ? raw.lng : parseFloat(raw.lng);

  if (isNaN(lat) || isNaN(lng)) return null;

  // Station Matching
  let nearestStation = raw.nearestStation || '鄰近車站';
  let stationLine = raw.stationLine || '';
  let walkMin = typeof raw.walkMinutes === 'number' && Number.isFinite(raw.walkMinutes) ? raw.walkMinutes : null;

  if (stationsList && stationsList.length > 0) {
    const match = findNearestStation(lat, lng, stationsList, 3000);
    if (match.station) {
      nearestStation = match.station.name;
      walkMin = match.walkMinutes ?? null;
      stationLine = match.station.lines?.[0] || 'JR / 地鐵';
    } else if (!raw.nearestStation || raw.nearestStation === '鄰近車站') {
      nearestStation = '周邊生活圈';
      walkMin = null;
    }
  }

  const prefecture = raw.prefecture || detectPrefectureFromAddress(raw.address);
  const region = raw.region || getRegionByPrefecture(prefecture);

  let tags = [];
  if (Array.isArray(raw.tags)) tags = [...raw.tags];
  else if (typeof raw.tags === 'string') tags = raw.tags.split(/[,，]/).map(t => t.trim()).filter(Boolean);

  const notes = raw.notes || `${raw.brand} 日本全國門市，地址：${raw.address}。`;
  const openingHours =
    normalizeOpeningHoursText(raw.openingHours || raw.hours || '') ||
    (raw.is24Hours ? '24小時營業' : '') ||
    extractHoursFromLegacyNotes(notes, tags);

  const has24h = Boolean(raw.is24Hours) || /24時間|24小時|24\/7/.test(openingHours);
  if (has24h && !tags.includes('24小時營業')) tags.unshift('24小時營業');
  if (Number.isFinite(walkMin) && walkMin > 0 && walkMin <= 3 && !tags.includes('車站步行3分內')) tags.push('車站步行3分內');
  if (raw.hasWifi && !tags.includes('提供Wi-Fi')) tags.push('提供Wi-Fi');
  if (raw.hasPower && !tags.includes('提供充電插座')) tags.push('提供充電插座');

  // Policy A+: 不再寫入預設 Unsplash 通用假示意圖
  const imageUrl = '';

  const cleanId = raw.id.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase();

  return {
    id: cleanId,
    category: raw.category || '美食餐廳',
    subcategory: raw.subcategory || '平價美食',
    brand: raw.brand,
    name: raw.name,
    nameJa: raw.nameJa || raw.name,
    region,
    prefecture,
    nearestStation,
    stationLine,
    stationAccess: raw.stationAccess || (Number.isFinite(walkMin) ? `鄰近 ${nearestStation} 步行約 ${walkMin} 分鐘` : '郊區／周邊生活圈（無 3km 內主要車站）'),
    walkMinutes: walkMin,
    address: raw.address,
    coordinates: `${lat}, ${lng}`,
    lat,
    lng,
    ...(raw.coordSource ? { coordSource: raw.coordSource } : {}),
    ...(raw.coordPrecision ? { coordPrecision: raw.coordPrecision } : {}),
    ...(raw.coordVerifiedAt ? { coordVerifiedAt: raw.coordVerifiedAt } : {}),
    phone: raw.phone || '',
    openingHours,
    googlePlaceId: String(raw.googlePlaceId || '').trim(),
    bookingUrl: raw.bookingUrl || raw.officialUrl || '',
    googleMapUrl: (() => {
      if (raw.googleMapUrl && !/^https?:\/\/(www\.)?google\.com\/maps\/search\/\?api=1&query=[0-9.-]+,[0-9.-]+$/i.test(raw.googleMapUrl)) {
        return raw.googleMapUrl;
      }
      const cleanAddr = (raw.address || '').replace(/〒?\s*\d{3}[-－]?\d{4}\s*/g, '').trim();
      const q = raw.name && cleanAddr ? `${raw.nameJa || raw.name} ${cleanAddr}` : (raw.name || cleanAddr || `${lat},${lng}`);
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q.replace(/[\u3000\s]+/g, ' ').trim())}`;
    })(),
    imageUrl,
    images: [],
    tags: tags.join(', '),
    notes
  };
}

/**
 * 將日本舊測地系 (Tokyo Datum / Bessel) 經緯度轉換為國際標準 WGS84
 * 用於修正 Navitime Citrus API 回傳座標約向東南偏移 450 公尺之系統性誤差
 */
export function tokyoDatumToWgs84(latT, lngT) {
  const lat = Number(latT);
  const lng = Number(lngT);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { lat: latT, lng: lngT };
  const wgsLat = lat - 0.00010695 * lat + 0.000017464 * lng + 0.0046017;
  const wgsLng = lng - 0.000046038 * lat - 0.000083043 * lng + 0.010040;
  return {
    lat: Number(wgsLat.toFixed(6)),
    lng: Number(wgsLng.toFixed(6))
  };
}
