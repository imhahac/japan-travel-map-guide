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

const BRAND_IMAGE_MAP = {
  'すき家': 'https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?auto=format&fit=crop&w=800&q=80',
  '松屋': 'https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?auto=format&fit=crop&w=800&q=80',
  '吉野家': 'https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?auto=format&fit=crop&w=800&q=80',
  '壽司郎': 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=800&q=80',
  '藏壽司': 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=800&q=80',
  'はま寿司': 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=800&q=80',
  'やよい軒': 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
  '大戶屋': 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
  '客美多咖啡': 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=800&q=80',
  'Bic Camera': 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&w=800&q=80',
  'Shake Shack': 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
  '薩莉亞': 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&w=800&q=80',
  '六厘舎': 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=800&q=80',
  '舎鈴': 'https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&w=800&q=80',
  'しゃぶ葉': 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=800&q=80',
  'Wendy\'s First Kitchen': 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=800&q=80',
  'ねぎし': 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80',
  'UNIQLO': 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=800&q=80',
  '無印良品': 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80',
  '3COINS': 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80',
  'LOFT': 'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=800&q=80',
  'DAISO': 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=800&q=80',
  '藍瓶咖啡': 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=800&q=80',
  '天丼てんや': 'https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?auto=format&fit=crop&w=800&q=80',
  'なか卯': 'https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?auto=format&fit=crop&w=800&q=80',
  'はなまるうどん': 'https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&w=800&q=80',
  '丸亀製麺': 'https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&w=800&q=80',
  '多慶屋': 'https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?auto=format&fit=crop&w=800&q=80',
  '大國藥妝': 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=800&q=80',
  '札幌藥妝': 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=800&q=80',
  '三井 Outlet Park': 'https://images.unsplash.com/photo-1567401893414-76b7b1e5a7a5?auto=format&fit=crop&w=800&q=80',
  'LaLaport': 'https://images.unsplash.com/photo-1519567241046-7f570eee3ce6?auto=format&fit=crop&w=800&q=80',
  'AEON 永旺夢樂城': 'https://images.unsplash.com/photo-1519567241046-7f570eee3ce6?auto=format&fit=crop&w=800&q=80',
  '沖繩 PARCO CITY': 'https://images.unsplash.com/photo-1519567241046-7f570eee3ce6?auto=format&fit=crop&w=800&q=80',
  '沖繩 ASHIBINAA': 'https://images.unsplash.com/photo-1567401893414-76b7b1e5a7a5?auto=format&fit=crop&w=800&q=80',
  'ABC-MART GRAND STAGE': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80',
  'Super Sports Xebio': 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=800&q=80',
  '鬼塚虎': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80',
  'Alpen': 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=800&q=80',
  'Super Hotel': 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80',
  'Dormy Inn': 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=800&q=80',
  '御宿野乃': 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=800&q=80'
};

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

export async function geocodeAddressViaGsi(address = '') {
  const cleaned = String(address || '')
    .replace(/〒?\s*\d{3}[-－]?\d{4}[\s\u3000]*/g, '')
    .replace(/\s+\S*(ビル|階|F|Ｆ|\d+F).*$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    const res = await fetch(
      `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(cleaned)}`,
      {
        signal: AbortSignal.timeout(7000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
        }
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return null;
    const [lng, lat] = data[0]?.geometry?.coordinates || [];
    if (isValidJpCoord(lat, lng)) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    }
  } catch {
    // ignore transient GSI errors
  }
  return null;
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

  const imageUrl = raw.imageUrl || BRAND_IMAGE_MAP[raw.brand] || 'https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&w=800&q=80';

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
    images: [imageUrl],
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
