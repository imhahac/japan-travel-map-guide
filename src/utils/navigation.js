/**
 * =========================================================================
 * 智慧複合層次步行導航與地圖連結工具 (Smart Navigation & Map URL Utilities)
 * =========================================================================
 * 專為赴日旅人打造：告別「純經緯度無名紅圖釘」與「行人道路吸附後巷死胡同」，
 * 採用「官方日文店名 + 日本在地地址」複合層次查詢，直擊 Google 官方 Place 商家卡片
 * 與商場/地下街之專屬行人通道，並支援起點車站聯程步行路線。
 */

import { sanitizeHttpUrl } from './sanitize.js';

/**
 * 文字標準化清理（全形空格、多餘空格壓縮）
 * @param {string} str 
 * @returns {string}
 */
export function normalizeText(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/[\u3000\s]+/g, ' ')
    .trim();
}

/**
 * 日本地址深度清洗（移除郵政編碼、重複店名綴詞）
 * @param {string} address 原始地址
 * @param {string} [storeName=''] 店家名稱
 * @returns {string}
 */
export function cleanJapaneseAddress(address, storeName = '') {
  if (!address || typeof address !== 'string') return '';

  let clean = address
    // 移除日本郵遞區號 (例: 〒160-0022、160-0022)
    .replace(/〒?\s*\d{3}[-－]?\d{4}\s*/g, '')
    // 統一全形數字與符號
    .replace(/[０-９]/g, s => String.fromCharCode(s.charCodeAt(0) - 0xFEE0))
    .trim();

  // 若地址末端重複帶有店名，予以剔除避免搜尋冗贅
  if (storeName && typeof storeName === 'string') {
    const escapedName = storeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(`\\s*${escapedName}\\s*$`, 'i'), '').trim();
  }

  return normalizeText(clean);
}

/**
 * 產製極致精準之導航查詢字串（四級安全回退防禦架構）
 * @param {object} spot 門市資料物件
 * @returns {string} 精準搜尋字串或座標字串
 */
export function buildNavigationQuery(spot) {
  if (!spot) return '';

  const name = normalizeText(spot.nameJa || spot.name || '');
  const rawAddress = spot.address || '';
  const cleanAddr = cleanJapaneseAddress(rawAddress, name);

  const hasValidStation = spot.nearestStation &&
    spot.nearestStation !== '周邊生活圈' &&
    spot.nearestStation !== '鄰近車站' &&
    !spot.nearestStation.includes('主要車站');

  const station = hasValidStation ? normalizeText(spot.nearestStation) : '';
  const prefecture = normalizeText(spot.prefecture || '');

  // 1. Tier 1 (最高優先)：日文官方店名 + 日本在地詳細地址（命中率最高、行人出入口最精準）
  if (name && cleanAddr && cleanAddr.length >= 4) {
    return `${name} ${cleanAddr}`.trim();
  }

  // 2. Tier 2 (次級防禦)：店名 + 都道府縣 + 最鄰近車站名（地址缺漏時）
  if (name && (prefecture || station)) {
    return `${name} ${prefecture} ${station}`.trim();
  }

  // 3. Tier 3 (一般防禦)：單純門市名稱
  if (name) {
    return name;
  }

  // 4. Tier 4 (極端兜底)：物理坐標浮點數
  if (typeof spot.lat === 'number' && typeof spot.lng === 'number' && Number.isFinite(spot.lat) && Number.isFinite(spot.lng)) {
    return `${spot.lat},${spot.lng}`;
  }

  return '';
}

/**
 * 產製起點車站標準搜尋字串
 * @param {object|string} station 車站物件或名稱
 * @returns {string} 結尾帶「駅」之日文標準站名
 */
export function formatStationOrigin(station) {
  if (!station) return '';
  const raw = typeof station === 'string' ? station : (station.nameJa || station.name || '');
  const clean = normalizeText(raw);
  if (!clean) return '';

  if (clean.endsWith('駅')) return clean;
  if (clean.endsWith('站')) return clean.replace(/站$/, '駅');
  return `${clean}駅`;
}

/**
 * 產製極致精準之 Google 地圖步行導航 Universal URL
 * @param {object} spot 門市資料
 * @param {object|string|null} [selectedStation=null] 使用者當前聚焦之車站 (選填)
 * @param {boolean} [forceFromCurrentLocation=false] 是否強制從目前 GPS 出發 (忽略起點車站)
 * @returns {string} 可直接開啟或喚醒 Google Maps App 之 Universal URL
 */
export function buildWalkingNavUrl(spot, selectedStation = null, forceFromCurrentLocation = false) {
  if (!spot) return '#';

  const destQuery = buildNavigationQuery(spot);
  if (!destQuery) return '#';

  const encodedDest = encodeURIComponent(destQuery);
  let url = `https://www.google.com/maps/dir/?api=1&destination=${encodedDest}&travelmode=walking&dir_action=navigate`;

  // 若在「車站生活圈聚焦模式」且非強制使用者當前 GPS，帶入起點車站
  if (selectedStation && !forceFromCurrentLocation) {
    const originStr = formatStationOrigin(selectedStation);
    if (originStr) {
      url += `&origin=${encodeURIComponent(originStr)}`;
    }
  }

  return url;
}

/**
 * 產製精確之 Google 地圖商家搜尋 / 詳情檢視 Universal URL
 * @param {object} spot 門市資料
 * @returns {string}
 */
export function buildGoogleMapSearchUrl(spot) {
  if (!spot) return '#';

  const query = buildNavigationQuery(spot);
  if (!query) return '#';

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

const TW_TO_JA_AREA_REPLACEMENTS = [
  ['沖繩縣', '沖縄県'],
  ['沖繩', '沖縄'],
  ['福岡縣', '福岡県'],
  ['愛知縣', '愛知県'],
  ['廣島縣', '広島県'],
  ['廣島', '広島'],
  ['靜岡縣', '静岡県'],
  ['靜岡', '静岡'],
  ['橫濱', '横浜'],
  ['澀谷', '渋谷'],
  ['淺草', '浅草'],
  ['關西', '関西'],
  ['國際', '国際'],
  ['機場', '空港'],
  ['縣', '県']
];

/**
 * 將繁體中文縣市／站名轉換為 Tabelog 可精準辨識之日文漢字
 */
export function toJapaneseAreaName(area) {
  let out = normalizeText(area || '');
  if (!out) return '';
  for (const [tw, ja] of TW_TO_JA_AREA_REPLACEMENTS) {
    if (out.includes(tw)) {
      out = out.split(tw).join(ja);
    }
  }
  return out;
}

/**
 * 嚴格驗證是否為合法 tabelog.com 網域（阻擋 evil-tabelog.com 仿冒與危險協定）
 */
export function isTabelogUrl(rawUrl) {
  const safe = sanitizeHttpUrl(rawUrl);
  if (!safe) return false;
  try {
    const host = new URL(safe).hostname.toLowerCase();
    return host === 'tabelog.com' || host.endsWith('.tabelog.com');
  } catch {
    return false;
  }
}

/**
 * 清理店名中括號英文／副標雜訊，提高 Tabelog sw 搜尋命中率
 */
function cleanTabelogKeyword(rawName) {
  return normalizeText(
    String(rawName || '')
      .replace(/[（(][^）)]*[）)]/g, ' ')
  ).slice(0, 40);
}

/**
 * 產製單一餐廳／私房點之 Tabelog 繁體中文版搜尋連結
 */
export function buildTabelogSpotSearchUrl(spot) {
  if (!spot) return 'https://tabelog.com/tw/';

  const sw = cleanTabelogKeyword(spot.nameJa || spot.name || '');
  const hasValidStation =
    spot.nearestStation &&
    spot.nearestStation !== '周邊生活圈' &&
    spot.nearestStation !== '鄰近車站' &&
    !spot.nearestStation.includes('主要車站');

  let sa = '';
  if (hasValidStation) {
    sa = formatStationOrigin(toJapaneseAreaName(spot.nearestStation));
  } else if (spot.prefecture) {
    sa = toJapaneseAreaName(spot.prefecture);
  }

  const params = new URLSearchParams();
  if (sw) params.set('sw', sw);
  if (sa) params.set('sa', sa);

  const qs = params.toString();
  return qs ? `https://tabelog.com/tw/rstLst/?${qs}` : 'https://tabelog.com/tw/';
}

/**
 * 產製車站或機場周邊之 Tabelog 繁體中文版「評分排序 (SrtT=rt)」美食清單連結
 * - 國際機場自動使用日文機場名（不誤加「駅」字尾）
 */
export function buildTabelogStationSearchUrl(station) {
  if (!station) return 'https://tabelog.com/tw/';

  const isAirport =
    Boolean(station.code) ||
    String(station.name || '').includes('機場') ||
    String(station.nameJa || '').includes('空港');

  let sa = '';
  if (isAirport) {
    const rawAirport = station.nameJa || station.name || '';
    // 例：「東京国際空港（羽田空港）」優先取括號內常用簡稱「羽田空港」，否則剔除括號
    const innerMatch = rawAirport.match(/[（(]([^）)]+空港)[）)]/);
    sa = toJapaneseAreaName(innerMatch ? innerMatch[1] : cleanTabelogKeyword(rawAirport));
  } else {
    const rawStation = station.nameJa || station.name || '';
    sa = formatStationOrigin(toJapaneseAreaName(rawStation));
  }

  const params = new URLSearchParams();
  if (sa) params.set('sa', sa);
  params.set('SrtT', 'rt');
  return `https://tabelog.com/tw/rstLst/?${params.toString()}`;
}

export const MAX_MULTI_STOP_ROUTE_POINTS = 10;

/**
 * v0.4.0: 產製 Google Maps 多站點步行路線 Universal URL（起點 + 最多 8 個 waypoints + 終點 = 上限 10 站）
 * - 自動清除店名中的 '|' 字元，防止破壞 Google Maps waypoints 管線分隔符
 */
export function buildTransitHopUrl(fromSpot, toSpot) {
  if (!fromSpot || !toSpot) return '#';
  const origin = buildNavigationQuery(fromSpot);
  const dest = buildNavigationQuery(toSpot);
  if (!origin || !dest) return '#';
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}&travelmode=transit`;
}

export function buildMultiStopWalkingRouteUrl(orderedSpots = [], travelMode = 'walking') {
  const valid = (orderedSpots || []).filter((s) => s && (s.name || (s.lat && s.lng)));
  if (valid.length === 0) {
    return { url: '#', totalCount: 0, usedCount: 0, isTruncated: false, travelMode };
  }
  if (valid.length === 1) {
    return {
      url: buildWalkingNavUrl(valid[0], null, true),
      totalCount: 1,
      usedCount: 1,
      isTruncated: false,
      travelMode
    };
  }

  const normalizedMode = travelMode === 'transit' ? 'transit' : 'walking';
  const capped = valid.slice(0, MAX_MULTI_STOP_ROUTE_POINTS);
  const toWaypointStr = (spot) => buildNavigationQuery(spot).replace(/\|+/g, ' ').trim();

  const origin = toWaypointStr(capped[0]);
  const destination = toWaypointStr(capped[capped.length - 1]);
  const midPoints = capped.slice(1, -1).map(toWaypointStr).filter(Boolean);

  let url = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=${normalizedMode}`;
  if (midPoints.length > 0) {
    url += `&waypoints=${midPoints.map((w) => encodeURIComponent(w)).join('%7C')}`;
  }

  return {
    url,
    totalCount: valid.length,
    usedCount: capped.length,
    isTruncated: valid.length > MAX_MULTI_STOP_ROUTE_POINTS,
    travelMode: normalizedMode
  };
}

/**
 * 讀取公開受 HTTP Referrer 保護之前端 Google Maps Embed Key（未設定時回傳空字串，自動降級）
 */
export function getGoogleMapsEmbedKey() {
  try {
    return String(import.meta?.env?.VITE_GOOGLE_MAPS_EMBED_KEY || '').trim();
  } catch {
    return '';
  }
}

/**
 * 免費無需 API Key 之 Google 360° 街景實景外部直達連結
 */
export function buildGoogleStreetViewUrl(spot) {
  if (!spot || !Number.isFinite(spot.lat) || !Number.isFinite(spot.lng)) return '#';
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${spot.lat},${spot.lng}`;
}

/**
 * Google Maps Embed API 360° 街景預覽網址（No-Cost / 無限次免費）
 */
export function buildGoogleEmbedStreetViewUrl(spot, apiKey = getGoogleMapsEmbedKey()) {
  const key = String(apiKey || '').trim();
  if (!key || !spot || !Number.isFinite(spot.lat) || !Number.isFinite(spot.lng)) return '';
  const params = new URLSearchParams({
    key,
    location: `${spot.lat},${spot.lng}`,
    fov: '80',
    language: 'zh-TW',
    region: 'JP'
  });
  return `https://www.google.com/maps/embed/v1/streetview?${params.toString()}`;
}

/**
 * Google Maps Embed API 官方商家卡預覽網址（優先使用 place_id，次級回退店名+地址查詢）
 */
export function buildGoogleEmbedPlaceUrl(
  spot,
  apiKey = getGoogleMapsEmbedKey(),
  { forceQueryFallback = false } = {}
) {
  const key = String(apiKey || '').trim();
  if (!key || !spot) return '';

  const params = new URLSearchParams({
    key,
    language: 'zh-TW',
    region: 'JP'
  });

  if (!forceQueryFallback && spot.googlePlaceId) {
    params.set('q', `place_id:${spot.googlePlaceId}`);
  } else {
    const query = buildNavigationQuery(spot);
    if (!query) return '';
    params.set('q', query);
    if (Number.isFinite(spot.lat) && Number.isFinite(spot.lng)) {
      params.set('center', `${spot.lat},${spot.lng}`);
      params.set('zoom', '17');
    }
  }

  return `https://www.google.com/maps/embed/v1/place?${params.toString()}`;
}
