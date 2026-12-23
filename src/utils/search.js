import { CATEGORIES, SUBCATEGORIES_MAP, BRANDS_REGISTRY } from '../constants/taxonomy.js';
import { resolveColloquialAlias } from './searchAliases.js';

// 常見日文漢字 / 繁體中文對應標準化表，讓使用者輸入繁中（如 淺草、澀谷、橫濱、拉麵）也能精準搜尋日文店名
const CHAR_NORMALIZE_MAP = {
  '駅': '站',
  '渋': '澀',
  '浅': '淺',
  '横': '橫',
  '広': '廣',
  '県': '縣',
  '国': '國',
  '伝': '傳',
  '恵': '惠',
  '桜': '櫻',
  '沢': '澤',
  '浜': '濱',
  '辺': '邊',
  '斎': '齋',
  '斉': '齊',
  '鉄': '鐵',
  '薬': '藥',
  '麺': '麵',
  '売': '賣',
  '臺': '台',
  '栄': '榮',
  '黒': '黑',
  '滝': '瀧',
  '亀': '龜',
  '蔵': '藏',
  '関': '關',
  '条': '條',
  '楽': '樂',
  '豊': '豐',
  '稲': '稻',
  '塩': '鹽',
  '実': '實',
  '満': '滿',
  '宝': '寶',
  '区': '區',
  'ヶ': 'ケ',
  'ヵ': 'ケ',
  'っ': 'つ'
};

const CHAR_NORMALIZE_REGEX = new RegExp(`[${Object.keys(CHAR_NORMALIZE_MAP).join('')}]`, 'g');

export function normalizeSearchText(str) {
  if (!str) return '';
  return String(str)
    .toLowerCase()
    // Full-width alphanumeric & space to half-width
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(CHAR_NORMALIZE_REGEX, (ch) => CHAR_NORMALIZE_MAP[ch] || ch)
    .trim();
}

const ROMAJI_TO_JA_ALIASES = {
  shinjuku: '新宿',
  shibuya: '澀谷',
  ikebukuro: '池袋',
  ueno: '上野',
  akihabara: '秋葉原',
  asakusa: '淺草',
  ginza: '銀座',
  tokyo: '東京',
  shinagawa: '品川',
  yokohama: '橫濱',
  kyoto: '京都',
  osaka: '大阪',
  namba: '難波',
  umeda: '梅田',
  shinsaibashi: '心齋橋',
  dotonbori: '道頓堀',
  tennoji: '天王寺',
  kobe: '神戶',
  nara: '奈良',
  nagoya: '名古屋',
  fukuoka: '福岡',
  hakata: '博多',
  tenjin: '天神',
  sapporo: '札幌',
  sendai: '仙台',
  hiroshima: '廣島',
  okinawa: '沖繩',
  naha: '那霸',
  toyoko: '東橫inn',
  apa: 'apa飯店',
  superhotel: 'super hotel',
  dormy: 'dormy inn',
  dormyinn: 'dormy inn',
  nono: '御宿野乃',
  onyado: '御宿野乃',
  lavista: 'dormy inn',
  ichiran: '一蘭',
  ippudo: '一風堂',
  sukiya: 'すき家',
  matsuya: '松屋',
  yoshinoya: '吉野家',
  nakau: 'なか卯',
  sushiro: '壽司郎',
  kurazushi: '藏壽司',
  hamazushi: 'はま寿司',
  ootoya: '大戶屋',
  yayoiken: 'やよい軒',
  komeda: '客美多',
  saizeriya: '薩莉亞',
  marugame: '丸龜製麵',
  hanamaru: 'はなまるうどん',
  tenya: 'てんや',
  donki: '唐吉訶德',
  donquijote: '唐吉訶德',
  matsukiyo: '松本清',
  daikoku: '大國藥妝',
  satudora: '札幌藥妝',
  takeya: '多慶屋',
  bic: 'bic camera',
  biccamera: 'bic camera',
  yodobashi: '友都八喜',
  uniqlo: 'uniqlo',
  muji: '無印良品',
  loft: 'loft',
  '3coins': '3coins',
  daiso: 'daiso',
  lalaport: 'lalaport',
  mitsui: '三井 outlet',
  aeon: 'aeon',
  abcmart: 'abc-mart',
  xebio: 'xebio',
  alpen: 'alpen',
  onitsuka: '鬼塚虎',
  afuri: 'afuri',
  jojoen: '敘敘苑',
  kamukura: '神座',
  shakeshack: 'shake shack',
  wendys: 'wendy',
  bluebottle: '藍瓶',
  ramen: '拉麵',
  sushi: '壽司',
  udon: '烏龍麵',
  yakiniku: '燒肉',
  yakitori: '燒鳥',
  tonkatsu: '炸豬排',
  curry: '咖哩',
  unagi: '鰻魚'
};

function matchesTokenOrRomaji(text, token) {
  if (text.includes(token)) return true;
  const jaAlias = ROMAJI_TO_JA_ALIASES[token] || resolveColloquialAlias(token);
  return jaAlias ? text.includes(jaAlias) : false;
}

export const REGION_PREFECTURE_MAP = {
  '北海道': ['北海道'],
  '東北': ['青森縣', '岩手縣', '宮城縣', '秋田縣', '山形縣', '福島縣'],
  '關東': ['東京都', '神奈川縣', '埼玉縣', '千葉縣', '茨城縣', '栃木縣', '群馬縣'],
  '東海・甲信越・北陸': ['愛知縣', '靜岡縣', '岐阜縣', '三重縣', '山梨縣', '長野縣', '新潟縣', '富山縣', '石川縣', '福井縣'],
  '近畿': ['大阪府', '京都府', '兵庫縣', '奈良縣', '滋賀縣', '和歌山縣'],
  '中國・四國': ['鳥取縣', '島根縣', '岡山縣', '廣島縣', '山口縣', '德島縣', '香川縣', '愛媛縣', '高知縣'],
  '九州・沖繩': ['福岡縣', '佐賀縣', '長崎縣', '熊本縣', '大分縣', '宮崎縣', '鹿兒島縣', '沖繩縣']
};

export const PREFECTURE_TO_REGION = Object.entries(REGION_PREFECTURE_MAP).reduce((acc, [region, prefs]) => {
  prefs.forEach((p) => {
    acc[p] = region;
  });
  return acc;
}, {});

const CANONICAL_PREFECTURES = Object.keys(PREFECTURE_TO_REGION);

const PREF_REPLACE_MAP = [
  [/県/g, '縣'],
  [/沖縄/g, '沖繩'],
  [/静岡/g, '靜岡'],
  [/広島/g, '廣島'],
  [/鹿児島/g, '鹿兒島'],
  [/徳島/g, '德島'],
  [/埼玉/g, '埼玉'],
  [/^大阪(?!府)/g, '大阪府'],
  [/^東京(?!都)/g, '東京都'],
  [/^京都(?!府)/g, '京都府']
];

const REGION_ALIAS_MAP = {
  'hokkaido': '北海道',
  '北海道': '北海道',
  'tohoku': '東北',
  '東北': '東北',
  'kanto': '關東',
  '関東': '關東',
  '關東': '關東',
  'chubu': '東海・甲信越・北陸',
  '中部': '東海・甲信越・北陸',
  '東海': '東海・甲信越・北陸',
  '甲信越': '東海・甲信越・北陸',
  '北陸': '東海・甲信越・北陸',
  '東海・甲信越・北陸': '東海・甲信越・北陸',
  'kansai': '近畿',
  'kinki': '近畿',
  '関西': '近畿',
  '關西': '近畿',
  '近畿': '近畿',
  'cyugoku': '中國・四國',
  'chugoku': '中國・四國',
  'shikoku': '中國・四國',
  '中国': '中國・四國',
  '中國': '中國・四國',
  '四国': '中國・四國',
  '四國': '中國・四國',
  '中國・四國': '中國・四國',
  'kyushu': '九州・沖繩',
  'okinawa': '九州・沖繩',
  '九州': '九州・沖繩',
  '沖縄': '九州・沖繩',
  '沖繩': '九州・沖繩',
  '九州・沖繩': '九州・沖繩'
};

export function inferPrefectureFromCoords(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return '其他';
  }
  let bestPref = '其他';
  let bestDistSq = Infinity;
  for (const [pref, center] of Object.entries(PREFECTURE_CENTERS)) {
    const dLat = lat - center[0];
    const dLng = lng - center[1];
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestPref = pref;
    }
  }
  return bestPref;
}

export function normalizePrefecture(rawPref, address = '', name = '', lat = null, lng = null) {
  const clean = (str) => {
    let out = String(str || '').trim();
    for (const [pattern, rep] of PREF_REPLACE_MAP) {
      out = out.replace(pattern, rep);
    }
    return out;
  };

  const candidate = clean(rawPref);
  if (PREFECTURE_TO_REGION[candidate]) {
    return candidate;
  }

  // 1. 先比對 rawPref 與 address（絕不讓店名如「京都勝牛 渋谷店」先搶判縣市）
  const addrProbe = clean(`${rawPref || ''} ${address || ''}`).trim();
  if (addrProbe) {
    for (const pref of CANONICAL_PREFECTURES) {
      if (addrProbe.includes(pref)) return pref;
    }
    for (const pref of CANONICAL_PREFECTURES) {
      const stem = pref.replace(/[都府縣]$/, '');
      if (stem.length >= 2 && addrProbe.includes(stem)) return pref;
    }
  }

  // 2. 次優先：透過已驗證之日本國土座標反推行政區
  if (typeof lat === 'number' && typeof lng === 'number' && lat >= 24 && lat <= 46 && lng >= 122 && lng <= 154) {
    return inferPrefectureFromCoords(lat, lng);
  }

  // 3. 最後才由店名文字兜底推斷
  const nameProbe = clean(name || '');
  if (nameProbe) {
    for (const pref of CANONICAL_PREFECTURES) {
      if (nameProbe.includes(pref)) return pref;
    }
    for (const pref of CANONICAL_PREFECTURES) {
      const stem = pref.replace(/[都府縣]$/, '');
      if (stem.length >= 2 && nameProbe.includes(stem)) return pref;
    }
  }

  return candidate || '其他';
}

export function normalizeRegion(rawRegion, canonicalPref = '') {
  const pref = PREFECTURE_TO_REGION[canonicalPref]
    ? canonicalPref
    : normalizePrefecture(canonicalPref);
  if (PREFECTURE_TO_REGION[pref]) {
    return PREFECTURE_TO_REGION[pref];
  }
  const key = String(rawRegion || '').trim().toLowerCase();
  if (REGION_ALIAS_MAP[key]) {
    return REGION_ALIAS_MAP[key];
  }
  const exact = String(rawRegion || '').trim();
  if (REGION_ALIAS_MAP[exact]) {
    return REGION_ALIAS_MAP[exact];
  }
  return exact || '其他';
}

export const PREFECTURE_CENTERS = {
  '北海道': [43.0642, 141.3469, 11],
  '青森縣': [40.8246, 140.7406, 11],
  '岩手縣': [39.7036, 141.1527, 11],
  '宮城縣': [38.2682, 140.8694, 12],
  '秋田縣': [39.7186, 140.1024, 11],
  '山形縣': [38.2404, 140.3633, 11],
  '福島縣': [37.7503, 140.4676, 11],
  '東京都': [35.6812, 139.7671, 12],
  '神奈川縣': [35.4437, 139.6380, 12],
  '埼玉縣': [35.8617, 139.6455, 12],
  '千葉縣': [35.6074, 140.1065, 11],
  '茨城縣': [36.3418, 140.4468, 11],
  '栃木縣': [36.5657, 139.8836, 11],
  '群馬縣': [36.3911, 139.0608, 11],
  '愛知縣': [35.1815, 136.9066, 12],
  '靜岡縣': [34.9756, 138.3828, 11],
  '岐阜縣': [35.3912, 136.7223, 11],
  '三重縣': [34.7303, 136.5086, 11],
  '山梨縣': [35.6642, 138.5684, 11],
  '長野縣': [36.6513, 138.1810, 11],
  '新潟縣': [37.9026, 139.0236, 11],
  '富山縣': [36.6953, 137.2113, 11],
  '石川縣': [36.5947, 136.6256, 12],
  '福井縣': [36.0652, 136.2216, 11],
  '大阪府': [34.6937, 135.5023, 12],
  '京都府': [35.0116, 135.7681, 12],
  '兵庫縣': [34.6913, 135.1830, 12],
  '奈良縣': [34.6851, 135.8048, 12],
  '滋賀縣': [35.0045, 135.8686, 11],
  '和歌山縣': [34.2260, 135.1675, 11],
  '鳥取縣': [35.5039, 134.2377, 11],
  '島根縣': [35.4723, 133.0505, 11],
  '岡山縣': [34.6618, 133.9344, 12],
  '廣島縣': [34.3966, 132.4596, 12],
  '山口縣': [34.1859, 131.4706, 11],
  '德島縣': [34.0658, 134.5593, 11],
  '香川縣': [34.3401, 134.0434, 12],
  '愛媛縣': [33.8416, 132.7657, 11],
  '高知縣': [33.5597, 133.5311, 11],
  '福岡縣': [33.5902, 130.4017, 12],
  '佐賀縣': [33.2494, 130.2988, 11],
  '長崎縣': [32.7503, 129.8777, 12],
  '熊本縣': [32.7898, 130.7417, 12],
  '大分縣': [33.2382, 131.6126, 11],
  '宮崎縣': [31.9111, 131.4239, 11],
  '鹿兒島縣': [31.5602, 130.5581, 12],
  '沖繩縣': [26.2124, 127.6809, 12]
};

export const REGION_CENTERS = {
  '北海道': [43.2203, 142.8635, 7],
  '東北': [39.1000, 140.8000, 7],
  '關東': [35.7500, 139.7500, 9],
  '東海・甲信越・北陸': [35.8000, 137.4000, 8],
  '近畿': [34.8000, 135.5000, 9],
  '中國・四國': [34.3000, 133.3000, 8],
  '九州・沖繩': [32.8000, 130.7000, 7]
};

// Build flat prefecture list once
const ALL_PREFECTURES = Object.entries(REGION_PREFECTURE_MAP).flatMap(([region, prefs]) =>
  prefs.map((name) => ({
    name,
    region,
    normName: normalizeSearchText(name),
    normRegion: normalizeSearchText(region),
    center: PREFECTURE_CENTERS[name] || null
  }))
);

const TW_DEP_TOKEN_CODES = {
  tpe: ['TPE'],
  '桃園': ['TPE'],
  '桃園機場': ['TPE'],
  '桃園飛': ['TPE'],
  '桃園直飛': ['TPE'],
  '台北桃園': ['TPE'],
  '台北': ['TPE', 'TSA'],
  '台北飛': ['TPE', 'TSA'],
  '台北直飛': ['TPE', 'TSA'],
  tsa: ['TSA'],
  '台北松山': ['TSA'],
  '松山機場': ['TSA'],
  '松山飛': ['TSA'],
  '松山直飛': ['TSA'],
  rmq: ['RMQ'],
  '台中': ['RMQ'],
  '台中機場': ['RMQ'],
  '台中飛': ['RMQ'],
  '台中直飛': ['RMQ'],
  '清泉崗': ['RMQ'],
  khh: ['KHH'],
  '高雄': ['KHH'],
  '高雄機場': ['KHH'],
  '高雄飛': ['KHH'],
  '高雄直飛': ['KHH'],
  '小港': ['KHH']
};

function getSpotSearchHaystack(spot) {
  if (spot.__searchHaystack !== undefined) return spot.__searchHaystack;
  const tagsStr = Array.isArray(spot.tags) ? spot.tags.join(' ') : (spot.tags || '');
  const haystack = normalizeSearchText(
    `${spot.name || ''} ${spot.nameJa || ''} ${spot.brand || ''} ${spot.category || ''} ${spot.subcategory || ''} ${spot.cuisine || ''} ${spot.nearestStation || ''} ${spot.prefecture || ''} ${spot.region || ''} ${spot.address || ''} ${tagsStr}`
  );
  // Cache non-enumerably if extensible, otherwise just return
  try {
    Object.defineProperty(spot, '__searchHaystack', { value: haystack, enumerable: false });
    Object.defineProperty(spot, '__normName', { value: normalizeSearchText(spot.name || ''), enumerable: false });
    Object.defineProperty(spot, '__normNameJa', { value: normalizeSearchText(spot.nameJa || ''), enumerable: false });
    Object.defineProperty(spot, '__normBrand', { value: normalizeSearchText(spot.brand || ''), enumerable: false });
  } catch {
    // Frozen object fallback
  }
  return haystack;
}

export function matchesSpotQuery(spot, rawQuery) {
  const normQuery = normalizeSearchText(rawQuery);
  if (!normQuery) return true;
  const tokens = normQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const haystack = getSpotSearchHaystack(spot);
  for (let i = 0; i < tokens.length; i++) {
    if (!matchesTokenOrRomaji(haystack, tokens[i])) return false;
  }
  return true;
}

function isInViewport(spot, vp) {
  if (!vp || !spot.lat || !spot.lng) return false;
  if (spot.lat < vp.south || spot.lat > vp.north) return false;
  if (vp.west <= vp.east) {
    return spot.lng >= vp.west && spot.lng <= vp.east;
  }
  return spot.lng >= vp.west || spot.lng <= vp.east;
}

/**
 * 統一地圖多實體搜尋：同時搜尋 車站、品牌/分類、都道府縣、地標商家
 */
export function searchMapEntities(
  rawQuery,
  {
    stations = [],
    airports = [],
    spots = [],
    mapViewport = null,
    limits = { airports: 3, stations: 4, brands: 4, prefectures: 3, spots: 6 }
  } = {}
) {
  const normQuery = normalizeSearchText(rawQuery);
  if (!normQuery) {
    return {
      airports: [],
      stations: [],
      brands: [],
      prefectures: [],
      spots: [],
      totalSpotMatches: 0
    };
  }

  const tokens = normQuery.split(/\s+/).filter(Boolean);

  // 0. Search International Airports (incl. Taiwan departure hubs & nicknames without polluting bare "松山"/"飛")
  const matchedAirports = [];
  for (let i = 0; i < airports.length; i++) {
    const ap = airports[i];
    const twDeps = Array.isArray(ap.twDepartures) ? ap.twDepartures : [];
    const aliasText = Array.isArray(ap.aliases) ? ap.aliases.join(' ') : '';
    const hubText = Array.isArray(ap.cityHubStations) ? ap.cityHubStations.join(' ') : '';
    const combined = normalizeSearchText(
      `${ap.code} ${ap.name} ${ap.nameJa || ''} ${ap.prefecture || ''} ${ap.line || ''} ${ap.transitSummary || ''} ${aliasText} ${hubText} 機場 空港 airport`
    );
    const allMatched = tokens.every((t) => {
      if (t === '直飛') return twDeps.length > 0;
      const depCodes = TW_DEP_TOKEN_CODES[t];
      if (depCodes) {
        return depCodes.some((c) => twDeps.includes(c)) || matchesTokenOrRomaji(combined, t);
      }
      return matchesTokenOrRomaji(combined, t);
    });
    if (allMatched) {
      let score = 40;
      if (normalizeSearchText(ap.code) === normQuery) score = 120;
      else if (normalizeSearchText(ap.name).includes(normQuery)) score = 95;
      else if (ap.isFeatured) score = 55;
      matchedAirports.push({ item: ap, score });
    }
  }
  matchedAirports.sort((a, b) => b.score - a.score);

  // 1. Search Stations
  const matchedStations = [];
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const normName = normalizeSearchText(st.name);
    const normPref = normalizeSearchText(st.prefecture);
    const normLine = normalizeSearchText(st.line);
    const combined = `${normName} ${normPref} ${normLine}`;

    if (tokens.every((t) => matchesTokenOrRomaji(combined, t))) {
      let score = 0;
      if (normName === normQuery || normName === `${normQuery}站`) score += 100;
      else if (normName.startsWith(normQuery)) score += 60;
      else if (normName.includes(normQuery)) score += 40;
      else score += 15;
      score += Math.min(25, (st.count || 0) / 5);
      matchedStations.push({ item: st, score });
    }
  }
  matchedStations.sort((a, b) => b.score - a.score);

  // 2. Search Brands & Categories / Subcategories
  const matchedBrands = [];
  for (let i = 0; i < BRANDS_REGISTRY.length; i++) {
    const b = BRANDS_REGISTRY[i];
    const aliases = [b.id, b.label, b.shortLabel, ...(b.aliases || [])]
      .map(normalizeSearchText)
      .filter(Boolean);
    const hit = tokens.every((t) => aliases.some((a) => matchesTokenOrRomaji(a, t)));
    if (hit) {
      let score = 40;
      if (aliases.some((a) => a === normQuery)) score = 100;
      else if (aliases.some((a) => a.startsWith(normQuery))) score = 75;
      matchedBrands.push({
        type: 'brand',
        id: b.id,
        label: b.shortLabel || b.label,
        category: b.category,
        subcategory: b.subcategory,
        color: b.color,
        score
      });
    }
  }

  // Also check top categories & subcategories
  CATEGORIES.forEach((cat) => {
    if (cat.id === 'all') return;
    const normLabel = normalizeSearchText(`${cat.id} ${cat.label}`);
    if (tokens.every((t) => matchesTokenOrRomaji(normLabel, t))) {
      matchedBrands.push({
        type: 'category',
        id: cat.id,
        label: cat.label,
        category: cat.id,
        color: cat.color,
        score: normLabel.includes(normQuery) ? 85 : 50
      });
    }
  });

  Object.entries(SUBCATEGORIES_MAP).forEach(([catId, subs]) => {
    subs.forEach((sub) => {
      if (sub.id === 'all') return;
      const normSub = normalizeSearchText(`${sub.id} ${sub.label}`);
      if (tokens.every((t) => matchesTokenOrRomaji(normSub, t))) {
        matchedBrands.push({
          type: 'subcategory',
          id: sub.id,
          label: sub.label,
          category: catId,
          subcategory: sub.id,
          color: '#00489d',
          score: normSub.includes(normQuery) ? 80 : 45
        });
      }
    });
  });

  matchedBrands.sort((a, b) => b.score - a.score);

  // 3. Search Prefectures
  const matchedPrefectures = [];
  for (let i = 0; i < ALL_PREFECTURES.length; i++) {
    const p = ALL_PREFECTURES[i];
    const combined = `${p.normName} ${p.normRegion}`;
    if (tokens.every((t) => matchesTokenOrRomaji(combined, t))) {
      const score = p.normName.startsWith(normQuery) ? 90 : (p.normName.includes(normQuery) ? 60 : 30);
      matchedPrefectures.push({ item: p, score });
    }
  }
  matchedPrefectures.sort((a, b) => b.score - a.score);

  // 4. Search Spots (14,000+ items — fast scan with top-K tracking)
  let totalSpotMatches = 0;
  const topSpots = [];
  const maxSpots = limits.spots || 6;

  for (let i = 0; i < spots.length; i++) {
    const spot = spots[i];
    const haystack = getSpotSearchHaystack(spot);
    let matched = true;
    for (let t = 0; t < tokens.length; t++) {
      if (!matchesTokenOrRomaji(haystack, tokens[t])) {
        matched = false;
        break;
      }
    }
    if (!matched) continue;

    totalSpotMatches++;

    const normName = spot.__normName || normalizeSearchText(spot.name);
    const normNameJa = spot.__normNameJa || normalizeSearchText(spot.nameJa);
    const normBrand = spot.__normBrand || normalizeSearchText(spot.brand);

    let score = 10;
    if (normName === normQuery || normNameJa === normQuery) score += 100;
    else if (normName.startsWith(normQuery) || normNameJa.startsWith(normQuery)) score += 65;
    else if (normName.includes(normQuery) || normNameJa.includes(normQuery)) score += 45;
    else if (normBrand.includes(normQuery)) score += 25;

    if (isInViewport(spot, mapViewport)) {
      score += 30;
    }
    if (typeof spot.walkMinutes === 'number' && spot.walkMinutes >= 0 && spot.walkMinutes <= 3) {
      score += 5;
    }

    if (topSpots.length < maxSpots) {
      topSpots.push({ item: spot, score, inView: isInViewport(spot, mapViewport) });
      if (topSpots.length === maxSpots) {
        topSpots.sort((a, b) => b.score - a.score);
      }
    } else if (score > topSpots[maxSpots - 1].score) {
      topSpots[maxSpots - 1] = { item: spot, score, inView: isInViewport(spot, mapViewport) };
      topSpots.sort((a, b) => b.score - a.score);
    }
  }
  topSpots.sort((a, b) => b.score - a.score);

  return {
    airports: matchedAirports.slice(0, limits.airports || 3).map((x) => x.item),
    stations: matchedStations.slice(0, limits.stations || 4).map((x) => x.item),
    brands: matchedBrands.slice(0, limits.brands || 4),
    prefectures: matchedPrefectures.slice(0, limits.prefectures || 3).map((x) => x.item),
    spots: topSpots.map((x) => ({ ...x.item, _inView: x.inView })),
    totalSpotMatches
  };
}
