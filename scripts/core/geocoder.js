/**
 * =========================================================================
 * 統一地理編碼與座標精度驗收核心 (Unified Geocoder & Precision Gate)
 * =========================================================================
 * 所有爬蟲與資料修復腳本的唯一地理編碼入口，徹底杜絕：
 *   1. Google Maps iframe `!2d!3d` 系統性西偏 200-240m
 *   2. GSI 誤匹配 `日本、` 字首 → 長野県麻績村日 (179-702 km)
 *   3. GSI 靜默退回市區質心（如京都中京區 35.009998, 135.751389）
 *   4. 靜默退回東京站 / 新宿 / 縣廳預設座標
 *   5. HTML 標籤、活動公告、交通指示混入地址欄位
 */

import { JAPAN_BOUNDS } from './validator.js';
import { calculateDistance } from './geo.js';

export const JP_PREFECTURES = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県',
  '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県',
  '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県',
  '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県',
  '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県',
  '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'
];

const PREF_ZH_TO_JA = [
  ['縣', '県'], ['廣', '広'], ['靜', '静'], ['兒', '児'], ['繩', '縄'],
  ['濱', '浜'], ['澤', '沢'], ['櫻', '桜'], ['邊', '辺'], ['豐', '豊'],
  ['島', '島'], ['德', '徳'], ['崎', '崎'], ['潟', '潟']
];

const GARBAGE_ADDR_REGEX = /(POP\s*UP|ポップアップ|イベント|【予告】|の情報はこちら|改札より|徒歩\s*\d+\s*分|下車|直結\(|無料シャトル|駅」?(?:より|から|東口|西口|南口|北口|直結)|※臨時|キャンペーン)/i;
const HARD_GARBAGE_ADDR_REGEX = /(POP\s*UP\s*STORE|【予告】|の情報はこちら|※臨時休業|キャンペーン実施中)/i;

const KYOTO_STREET_REGEX = /京都府京都市.*?(通|通り).*(上ル|上る|下ル|下る|東入|西入)/;

const DEFAULT_HEADERS = {
  'User-Agent': 'JapanTravelMapGuide/1.0 (+https://japan-travel-map-guide.pages.dev)'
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

/**
 * 清除 HTML 標籤、HTML 實體與多餘空白
 */
export function stripHtmlAndEntities(raw = '') {
  return String(raw || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[\u3000\s]+/g, ' ')
    .trim();
}

/**
 * 清洗地址文字（移除 HTML、開頭「日本、」與重複都道府縣）
 */
export function sanitizeAddressText(raw = '') {
  let out = stripHtmlAndEntities(raw)
    .replace(/^日本\s*[、,]\s*/g, '')
    .replace(/^\s*〒\s*(\d{3})[-－−‐ー]?(\d{4})\s*/, '〒$1-$2 ')
    .replace(/\s+日本$/g, '')
    .trim();

  // 清除重複都道府縣字首（含繁簡混用：沖繩縣沖縄県、北海道北海道、福岡県県）
  const normalizedPref = normalizeJpPrefToken(out);
  for (const p of JP_PREFECTURES) {
    const dupNormRe = new RegExp(`^(〒\\d{3}-\\d{4}\\s+)?(${p})\\s*\\2`);
    if (dupNormRe.test(normalizedPref)) {
      const m = out.match(/^(〒\d{3}-\d{4}\s+)?(\S{2,4}?[都道府県縣])\s*(\S{2,4}?[都道府県縣])/);
      if (m && normalizeJpPrefToken(m[2]) === p && normalizeJpPrefToken(m[3]) === p) {
        out = `${m[1] || ''}${m[2]}${out.slice(m[0].length)}`;
      }
    }
  }
  out = out.replace(/([都道府県縣])\1+/g, '$1');
  return out;
}

/**
 * 檢查是否為明顯非地址的髒字串（活動公告、交通路線、導連文字）
 */
export function isGarbageAddress(raw = '') {
  const s = stripHtmlAndEntities(raw);
  if (!s) return true;
  if (HARD_GARBAGE_ADDR_REGEX.test(s)) return true;
  // 若已具備完整日本都道府縣＋番地門牌（排除純日期如 2026年1月），視為合法地址
  const hasRealPref = JP_PREFECTURES.some((p) => s.includes(p));
  const withoutDates = s.replace(/\d{4}年\d{1,2}月(?:\d{1,2}日)?/g, '');
  const hasStreetNumber = /[0-9０-９]+[丁目番地号\-－−‐ー][0-9０-９]|[0-9０-９]+(?:丁目|番地?|号)|[町丁目][0-9０-９]+/.test(withoutDates);
  if (hasRealPref && hasStreetNumber) return false;
  if (GARBAGE_ADDR_REGEX.test(s)) return true;
  return false;
}

/**
 * 準備給 GSI AddressSearch 的乾淨查詢字串（嚴格剝離「日本、」、郵遞區號與樓層/建物名）
 */
export function buildGsiQuery(rawAddress = '') {
  let q = sanitizeAddressText(rawAddress)
    .replace(/^〒\d{3}-\d{4}\s*/g, '')
    .replace(/日本\s*[、,]\s*/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .trim();

  // 統一全形數字與連字號（保留片假名長音符號「ー」，避免把 ミーナ京都 破壞成 ミ-ナ京都）
  q = q
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[−‐–—－]/g, '-')
    .replace(/(?<=\d)ー(?=\d)|(?<=\d)ー|ー(?=\d)/g, '-')
    .replace(/(\d+)[Ff階]\b.*$/g, '')
    .replace(/(?:B\d+F?|\d+階|[一二三四五六七八九十]+階).*$/i, '')
    .trim();

  // 將 `東京都 台東区上野` 的行政區間多餘空白合併，但保留地址後方的建物名作為切割點
  const firstSpaceIdx = q.search(/\s+/);
  if (firstSpaceIdx > 0) {
    const head = q.slice(0, firstSpaceIdx);
    const tail = q.slice(firstSpaceIdx).trim();
    // 若前半段僅為都道府縣或僅到市/區且無數字，合併後半段繼續取街號
    if (JP_PREFECTURES.includes(head) || !/\d/.test(head)) {
      q = `${head}${tail.replace(/\s+/g, ' ')}`;
    }
  }

  // 在第一個完整番地門牌後截斷建物名稱（例：`東京都港区六本木6-2-31 六本木ヒルズ` → `東京都港区六本木6-2-31`）
  const addrCoreMatch = q.match(
    /^(.+?(?:\d+丁目\d+番地?\d*号?|\d+丁目\d+-\d+(?:-\d+)?|\d+丁目\d+|\d+番地\d*(?:-\d+)?|\d+番\d*号?|\d+-\d+(?:-\d+)?|\d+-\d+))/
  );
  if (addrCoreMatch) {
    q = addrCoreMatch[1].replace(/\s+/g, '');
  } else {
    q = q.replace(/\s+/g, '');
  }

  return q.replace(/^日本/, '').trim();
}

export function normalizeJpPrefToken(str = '') {
  let out = String(str || '');
  for (const [zh, ja] of PREF_ZH_TO_JA) out = out.replaceAll(zh, ja);
  return out;
}

/**
 * 擷取正規化的都道府縣與主要行政區（市/區/郡/町/村）
 */
export function extractPrefAndMuni(raw = '') {
  const s = normalizeJpPrefToken(sanitizeAddressText(raw)).replace(/^〒\d{3}-\d{4}\s*/g, '').replace(/\s+/g, '');
  const pref = JP_PREFECTURES.find((p) => s.includes(p)) || '';
  const rest = pref ? s.slice(s.indexOf(pref) + pref.length) : s;
  // 允許市名內含都/府/道/県（京都市、宇都宮市、府中市、甲府市、別府市、尾道市、四街道市）與雙市名（四日市市、廿日市市、野々市市）
  let muni = '';
  const specialDoubleCity = rest.match(/^(四日市市|廿日市市|野々市市)/);
  if (specialDoubleCity) {
    muni = specialDoubleCity[1];
  } else {
    const muniMatch = rest.match(/^(.{1,8}?市(?:[^市]{1,6}?区)?|.{1,6}?区|.{1,8}?郡.{1,6}?[町村]|.{1,6}?[町村])/);
    if (muniMatch) muni = muniMatch[1];
  }
  return { pref, muni };
}

/**
 * 驗證 GSI 回傳標題是否與輸入地址的都道府縣＋行政區一致
 */
export function matchesAdminArea(inputAddress = '', matchedTitle = '') {
  const inArea = extractPrefAndMuni(inputAddress);
  const outArea = extractPrefAndMuni(matchedTitle);
  if (!inArea.pref) {
    return Boolean(inArea.muni && outArea.muni && (outArea.muni.includes(inArea.muni) || inArea.muni.includes(outArea.muni)));
  }
  if (inArea.pref !== outArea.pref) return false;
  if (!inArea.muni) {
    // 若原地址含有行政區關鍵字卻沒解析出來，拒絕盲目通過
    const rest = normalizeJpPrefToken(inputAddress).replace(/^〒\d{3}-\d{4}\s*/g, '').replace(inArea.pref, '');
    return !/[市区郡町村]/.test(rest);
  }
  if (!outArea.muni) return false;
  const stripGun = (m) => m.replace(/^[^郡]+郡/, '');
  const a = stripGun(inArea.muni);
  const b = stripGun(outArea.muni);
  return a === b || a.startsWith(b) || b.startsWith(a);
}

/**
 * 判定 GSI 回傳 `properties.title` 之精度層級
 * @returns {'building'|'block'|'town'|'city'|'pref'|'unknown'}
 */
export function classifyGsiPrecision(matchedTitle = '') {
  const t = String(matchedTitle || '').trim();
  if (!t) return 'unknown';
  if (/(?:[0-9０-９]+号|[0-9０-９]+番地[0-9０-９]+|[0-9０-９]+-[0-9０-９]+)(?:\s|$)/.test(t)) {
    return 'building';
  }
  if (/(?:[0-9０-９]+番地?|[0-9０-９]+番|[0-9０-９一二三四五六七八九十]+丁目[0-9０-９]+)(?:\s|$)/.test(t)) {
    return 'block';
  }
  if (/(?:[0-9０-９一二三四五六七八九十]+丁目|字[^\s]{1,8})$/.test(t)) {
    return 'town';
  }
  if (JP_PREFECTURES.includes(t)) return 'pref';
  // 僅當結尾為行政區且前面不含已進入下層市/區時才判定為 city（防止把「京都市下京区東塩小路町」誤判為 city）
  const { pref, muni } = extractPrefAndMuni(t);
  const stripped = t.replace(pref, '').replace(muni, '');
  if (!stripped && /(?:市|区|町|村)$/.test(t)) return 'city';
  return 'town';
}

const PRECISION_RANK = {
  unknown: 0,
  pref: 1,
  city: 2,
  town: 3,
  block: 4,
  building: 5
};

export function isAcceptablePrecision(precision, minPrecision = 'block') {
  return (PRECISION_RANK[precision] || 0) >= (PRECISION_RANK[minPrecision] || 4);
}

export async function geocodeGsiStrict(rawAddress, { minPrecision = 'block', timeoutMs = 8000 } = {}) {
  if (!rawAddress || isGarbageAddress(rawAddress)) return null;
  const query = buildGsiQuery(rawAddress);
  if (!query || query.length < 4) return null;

  // 若為京都傳統「通り上る/下る」且不含一般丁目番地，先試原字串去掉郵遞區號，若失敗讓呼叫端轉 Photon
  const queries = [query];
  // 京都傳統「通り上る/下る/東入/西入」→ 剝離路名描述改以「市區＋町名＋番地」精準查詢 GSI（含平假名「入る」）
  const kyotoStripped = query.replace(/(京都府京都市[^区]+区)[^0-9０-９]*?(?:通|通り)[^0-9０-９]*?(?:上[ルる]|下[ルる]|東入[ルる]?|西入[ルる]?|北入[ルる]?|南入[ルる]?)/, '$1');
  if (kyotoStripped !== query) {
    queries.unshift(kyotoStripped);
  }
  const noHyphenLast = query.replace(/-\d+$/, '');
  if (noHyphenLast !== query && /\d/.test(noHyphenLast)) {
    queries.push(noHyphenLast);
  }

  let bestTownCandidate = null;
  for (const q of queries) {
    try {
      const res = await fetch(
        `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(q)}`,
        { signal: AbortSignal.timeout(timeoutMs), headers: DEFAULT_HEADERS }
      );
      if (!res.ok) continue;
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) continue;

      for (const hit of data.slice(0, 3)) {
        const title = String(hit?.properties?.title || '').trim();
        const coords = hit?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const [lng, lat] = coords;
        if (!isValidJpCoord(lat, lng)) continue;
        if (!matchesAdminArea(rawAddress, title)) continue;

        const precision = classifyGsiPrecision(title);
        const result = {
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          coordSource: precision === 'building' ? 'gsi_building' : `gsi_${precision}`,
          coordPrecision: precision,
          matchedTitle: title
        };

        if (isAcceptablePrecision(precision, minPrecision)) {
          return result;
        }
        if (precision === 'town' && !bestTownCandidate) {
          bestTownCandidate = result;
        }
      }
    } catch {
      // ignore transient network failure
    }
  }

  return isAcceptablePrecision('town', minPrecision) ? bestTownCandidate : null;
}

/**
 * OSM Photon 查詢（主要作為京都「通り上る下る」與 GSI 缺門牌之補位）
 */
export async function geocodeOsmPhoton(queryText, expectedAddress = '', { timeoutMs = 8000 } = {}) {
  const q = sanitizeAddressText(queryText).replace(/^〒\d{3}-\d{4}\s*/g, '').trim();
  if (!q) return null;
  try {
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=5`,
      { signal: AbortSignal.timeout(timeoutMs), headers: DEFAULT_HEADERS }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const features = Array.isArray(data?.features) ? data.features : [];
    const expected = extractPrefAndMuni(expectedAddress);

    for (const f of features) {
      const [lng, lat] = f?.geometry?.coordinates || [];
      if (!isValidJpCoord(lat, lng)) continue;
      const p = f?.properties || {};
      if (p.countrycode && String(p.countrycode).toUpperCase() !== 'JP') continue;
      const candidateAddr = `${p.state || ''}${p.city || ''}${p.county || ''}${p.district || ''}${p.suburb || ''}`;
      if ((expected.pref || expected.muni) && (!candidateAddr || !matchesAdminArea(expectedAddress, candidateAddr))) {
        continue;
      }
      // 拒絕僅有 city/state/place 級的大區域點
      if (p.osm_value === 'city' || p.osm_value === 'administrative' || p.type === 'city' || p.type === 'state' || p.osm_key === 'place') {
        continue;
      }
      // 若呼叫端提供店名，檢查至少一項核心關鍵字重疊（防止匹配同區無關マンション）
      const qTokens = q.split(/[\s\u3000・()（）]+/).filter((t) => t.length >= 2 && !/^(東京都|大阪府|京都府|北海道|.{2,3}県|〒)/.test(t));
      const candidateName = String(p.name || '');
      if (candidateName && qTokens.length > 0 && !p.housenumber) {
        const hitName = qTokens.some((tok) => candidateName.includes(tok) || tok.includes(candidateName));
        if (!hitName) continue;
      }
      return {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        coordSource: 'osm_photon',
        coordPrecision: p.housenumber ? 'building' : 'block',
        matchedTitle: `${p.name || ''} ${p.city || ''} ${p.street || ''} ${p.housenumber || ''}`.trim()
      };
    }
  } catch {
    // ignore transient error
  }
  return null;
}

/**
 * 統一座標解析策略：
 *   1. 若有官方 API 經緯度（非 iframe `!2d!3d`）且與 GSI 核驗差 <= 150m（或 GSI 無結果）→ 保留官方精度
 *   2. 否則採用嚴格驗收之 GSI `building`/`block` 結果
 *   3. 若為京都傳統地址或 GSI 僅達 town 以下 → 嘗試 OSM Photon
 *   4. 查無可信結果一律回傳 null，絕不靜默退回東京站/新宿/縣廳
 */
export async function resolveVerifiedCoord({
  officialLat = null,
  officialLng = null,
  address = '',
  name = '',
  isIframeEmbed = false,
  minPrecision = 'block',
  maxDriftMeters = 120,
  allowTownFallback = false
} = {}) {
  const cleanAddr = sanitizeAddressText(address);
  if (!cleanAddr || isGarbageAddress(cleanAddr)) return null;

  const hasOfficial = !isIframeEmbed && isValidJpCoord(officialLat, officialLng);
  const gsi = await geocodeGsiStrict(cleanAddr, { minPrecision: allowTownFallback ? 'town' : minPrecision });

  if (hasOfficial && gsi) {
    const dist = calculateDistance(officialLat, officialLng, gsi.lat, gsi.lng);
    if (dist <= maxDriftMeters) {
      return {
        lat: Number(officialLat.toFixed(6)),
        lng: Number(officialLng.toFixed(6)),
        coordSource: 'official_api',
        coordPrecision: 'building',
        matchedTitle: gsi.matchedTitle
      };
    }
    if (gsi.coordPrecision === 'town' && dist <= 1500) {
      return {
        lat: Number(officialLat.toFixed(6)),
        lng: Number(officialLng.toFixed(6)),
        coordSource: 'official_api',
        coordPrecision: 'building',
        matchedTitle: gsi.matchedTitle
      };
    }
    return gsi;
  }

  if (hasOfficial) {
    return {
      lat: Number(officialLat.toFixed(6)),
      lng: Number(officialLng.toFixed(6)),
      coordSource: 'official_api_unverified',
      coordPrecision: 'block',
      matchedTitle: ''
    };
  }

  if (gsi && isAcceptablePrecision(gsi.coordPrecision, minPrecision)) {
    return gsi;
  }

  // 京都傳統地址或 GSI 未達精度門檻時，改用 OSM Photon 複核
  if (KYOTO_STREET_REGEX.test(cleanAddr) || !gsi) {
    const photonQuery = name ? `${name} ${cleanAddr}` : cleanAddr;
    const osm = await geocodeOsmPhoton(photonQuery, cleanAddr);
    if (osm) return osm;
  }

  if (allowTownFallback && gsi) {
    return gsi;
  }

  return null;
}
