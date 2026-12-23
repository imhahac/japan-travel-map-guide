/**
 * 自然語言旅遊查詢意圖解析器
 * 將台灣旅客口語搜尋（例：「新宿 晚上11點 還開 拉麵」、「京都站 免稅 藥妝」、「博多 走路3分 飯店」）
 * 轉譯為可預覽、可微調的結構化篩選條件晶片，絕不誤吃一般店名。
 */

import { normalizeSearchText, PREFECTURE_TO_REGION } from './search.js';
import { resolveColloquialAlias } from './searchAliases.js';

const BRAND_INTENT_RULES = [
  { regex: /^(?:小七|小7|711|7-11|7-eleven|seven)$/i, brand: '7-Eleven', category: '便利商店', label: '7-Eleven' },
  { regex: /^(?:全家|familymart|fami|ファミリーマート)$/i, brand: 'FamilyMart', category: '便利商店', label: 'FamilyMart' },
  { regex: /^(?:勞森|羅森|lawson|ローソン)$/i, brand: 'Lawson', category: '便利商店', label: 'Lawson' },
  { regex: /^(?:唐吉|唐吉訶德|唐吉哥德|驚安殿堂|驚安|ドンキ|donki)$/i, brand: '唐吉訶德', category: '購物藥妝', label: '唐吉訶德' },
  { regex: /^(?:松本清|松清|matsukiyo)$/i, brand: '松本清', category: '購物藥妝', label: '松本清' },
  { regex: /^(?:大國|大國藥妝|daikoku)$/i, brand: '大國藥妝', category: '購物藥妝', label: '大國藥妝' },
  { regex: /^(?:一蘭|一蘭拉麵|ichiran)$/i, brand: '一蘭拉麵', category: '美食餐廳', label: '一蘭拉麵' },
  { regex: /^(?:一風堂|ippudo)$/i, brand: '一風堂', category: '美食餐廳', label: '一風堂' },
  { regex: /^(?:東橫|東橫inn|toyoko)$/i, brand: '東橫 INN', category: '飯店', label: '東橫 INN' },
  { regex: /^(?:apa|apa飯店)$/i, brand: 'APA飯店', category: '飯店', label: 'APA飯店' },
  { regex: /^(?:superhotel|超級酒店)$/i, brand: 'Super Hotel', category: '飯店', label: 'Super Hotel' },
  { regex: /^(?:dormy|dormyinn|多米)$/i, brand: 'Dormy Inn', category: '飯店', label: 'Dormy Inn' },
  { regex: /^(?:uniqlo|優衣庫)$/i, brand: 'UNIQLO', category: '購物藥妝', label: 'UNIQLO' },
  { regex: /^(?:無印|無印良品|muji)$/i, brand: '無印良品', category: '購物藥妝', label: '無印良品' },
  { regex: /^(?:大創|daiso)$/i, brand: 'DAISO', category: '購物藥妝', label: 'DAISO' }
];

const CATEGORY_INTENT_RULES = [
  { regex: /^(?:飯店|旅館|住宿|酒店)$/, category: '飯店', label: '飯店旅館' },
  { regex: /^(?:超商|便利商店|便利店)$/, category: '便利商店', label: '便利商店' },
  { regex: /^(?:藥妝|藥妝店|藥局|購物)$/, category: '購物藥妝', label: '購物藥妝' },
  { regex: /^(?:米其林|必比登)$/, category: '米其林餐廳', label: '米其林餐廳' },
  { regex: /^(?:tabelog|百名店|食べログ)$/i, category: 'Tabelog名店', label: 'Tabelog名店' },
  { regex: /^(?:吃飯|餐廳|美食|正餐|找吃的)$/, category: '美食餐廳', label: '美食餐廳' }
];

const CUISINE_INTENT_RULES = [
  { regex: /^(?:拉麵|拉面|ramen)$/i, cuisine: '拉麵', label: '拉麵' },
  { regex: /^(?:壽司|sushi)$/i, cuisine: '壽司', label: '壽司' },
  { regex: /^(?:燒肉|烤肉|yakiniku)$/i, cuisine: '燒肉', label: '燒肉' },
  { regex: /^(?:燒鳥|烤雞串|串燒|yakitori)$/i, cuisine: '燒鳥・串燒', label: '燒鳥・串燒' },
  { regex: /^(?:烏龍|烏龍麵|udon)$/i, cuisine: '烏龍麵', label: '烏龍麵' },
  { regex: /^(?:豬排|炸豬排|tonkatsu)$/i, cuisine: '炸豬排', label: '炸豬排' },
  { regex: /^(?:咖哩|curry)$/i, cuisine: '咖哩', label: '咖哩' },
  { regex: /^(?:鰻魚|鰻魚飯|unagi)$/i, cuisine: '鰻魚', label: '鰻魚' },
  { regex: /^(?:咖啡|咖啡廳)$/i, cuisine: '咖啡・甜點', label: '咖啡・甜點' }
];

const FEATURE_INTENT_RULES = [
  { regex: /^(?:0%退稅|0%手續費|免手續費)$/, feature: 'zero_tax_fee', label: '0%免手續費退稅', impliedCategory: '購物藥妝' },
  { regex: /^(?:免稅|退稅|tax[- ]?free)$/i, feature: 'tax_free', label: '免稅', impliedCategory: '購物藥妝' },
  { regex: /^(?:24小時|24h|24hr|全日)$/i, feature: '24h', label: '24H 營業' },
  { regex: /^(?:大浴場|溫泉|泡湯)$/, feature: 'public_bath', label: '大浴場', impliedCategory: '飯店' },
  { regex: /^(?:免費早餐|含早餐|附早餐)$/, feature: 'free_breakfast', label: '免費早餐', impliedCategory: '飯店' },
  { regex: /^(?:atm|提款|領錢)$/i, feature: 'atm', label: 'ATM 提款', impliedCategory: '便利商店' },
  { regex: /^(?:停車場|停車)$/, feature: 'parking', label: '附停車場' }
];

const WALK_REGEX = /(?:走路|步行|徒步)\s*(?:約|在)?\s*(\d{1,2})\s*(?:分|分鐘|min)(?:內|以內)?/i;
const HOUR_REGEX = /(晚上|凌晨|半夜|深夜|早上|清晨|中午|下午)?\s*(\d{1,2})\s*(?:點|時)(?:半|(\d{2})分?)?\s*(?:還開|有開|營業|營業中)?/;

/**
 * 解析自然語言搜尋句
 * @param {string} rawQuery
 * @param {{ stations?: Array, prefectures?: Array<string> }} context
 */
export function parseSmartTravelQuery(rawQuery = '', { stations = [] } = {}) {
  const input = String(rawQuery || '').trim();
  if (!input) {
    return { isSmart: false, chips: [], rawQuery: '', remainingQuery: '' };
  }

  let working = input;
  let station = null;
  let prefecture = null;
  let region = null;
  let category = null;
  let brand = null;
  let cuisine = null;
  let walkMaxMinutes = null;
  let openNow = false;
  let targetHourJst = null;
  let contextScene = null;
  const features = [];
  const chips = [];

  // 1. 步行時間（例：走路3分 / 步行 5 分鐘內）
  const walkMatch = working.match(WALK_REGEX);
  if (walkMatch) {
    const mins = parseInt(walkMatch[1], 10);
    if (Number.isFinite(mins) && mins >= 1 && mins <= 30) {
      walkMaxMinutes = mins <= 3 ? 3 : mins <= 5 ? 5 : mins <= 10 ? 10 : mins;
      chips.push({ kind: 'walk', value: walkMaxMinutes, label: `步行 ${walkMaxMinutes} 分內` });
      working = working.replace(walkMatch[0], ' ');
    }
  }

  // 2. 明確情境與時間（例：晚上11點還開 / 現在營業中 / 下雨 / 深夜）
  const hourMatch = working.match(HOUR_REGEX);
  if (hourMatch && (hourMatch[1] || /還開|有開|營業/.test(working))) {
    const period = hourMatch[1] || '';
    let h = parseInt(hourMatch[2], 10);
    if (/晚上|下午/.test(period) && h >= 1 && h <= 11) h += 12;
    if (/中午/.test(period) && h >= 1 && h <= 10) h += 12;
    if (/凌晨|半夜/.test(period) && h === 12) h = 0;
    if (h >= 0 && h <= 23) {
      targetHourJst = h;
      openNow = true;
      chips.push({ kind: 'targetHour', value: h, label: `${String(h).padStart(2, '0')}:00 營業` });
      if (h >= 22 || h <= 4) contextScene = 'late_night';
      working = working.replace(hourMatch[0], ' ');
    }
  }

  if (/現在營業中?|目前營業中?|現在還開|目前有開|還開著|還開/.test(working)) {
    openNow = true;
    chips.push({ kind: 'openNow', value: true, label: '現在營業中 (JST)' });
    working = working.replace(/現在營業中?|目前營業中?|現在還開|目前有開|還開著|還開/g, ' ');
  }

  if (/下雨|雨天|地下直結|淋雨/.test(working)) {
    contextScene = 'rainy_indoor';
    chips.push({ kind: 'scene', value: 'rainy_indoor', label: '☔ 雨天地下直結' });
    working = working.replace(/下雨|雨天|地下直結|淋雨/g, ' ');
  } else if (/宵夜|深夜|半夜|消夜/.test(working)) {
    contextScene = 'late_night';
    chips.push({ kind: 'scene', value: 'late_night', label: '🌙 深夜急救' });
    working = working.replace(/宵夜|深夜|半夜|消夜/g, ' ');
  } else if (/機場快線|剛下飛機|落地/.test(working)) {
    contextScene = 'airport_arrival';
    chips.push({ kind: 'scene', value: 'airport_arrival', label: '✈️ 機場快線樞紐' });
    working = working.replace(/機場快線|剛下飛機|落地/g, ' ');
  }

  // 3. 逐詞解析站點、縣市、品牌、分類、料理與特徵標籤
  const tokens = working.split(/\s+/).map((t) => t.trim()).filter(Boolean);
  const leftoverTokens = [];
  const stationByNorm = new Map();
  for (const st of stations) {
    const nFull = normalizeSearchText(st.name);
    const nStem = nFull.replace(/站$/, '');
    if (!stationByNorm.has(nFull)) stationByNorm.set(nFull, st);
    if (nStem.length >= 2 && !stationByNorm.has(nStem)) stationByNorm.set(nStem, st);
  }
  const allPrefs = Object.keys(PREFECTURE_TO_REGION);

  for (const rawTok of tokens) {
    const normTok = normalizeSearchText(rawTok);
    const aliasTok = resolveColloquialAlias(normTok);

    // 3a. Feature
    const featHit = FEATURE_INTENT_RULES.find((r) => r.regex.test(normTok));
    if (featHit) {
      if (!features.includes(featHit.feature)) {
        features.push(featHit.feature);
        chips.push({ kind: 'feature', value: featHit.feature, label: featHit.label });
      }
      if (!category && featHit.impliedCategory && tokens.length >= 2) {
        category = featHit.impliedCategory;
      }
      continue;
    }

    // 3b. Brand
    const brandHit = BRAND_INTENT_RULES.find((r) => r.regex.test(normTok) || (aliasTok && r.regex.test(aliasTok)));
    if (brandHit && !brand) {
      brand = brandHit.brand;
      category = category || brandHit.category;
      chips.push({ kind: 'brand', value: brandHit.brand, category: brandHit.category, label: brandHit.label });
      continue;
    }

    // 3c. Category
    const catHit = CATEGORY_INTENT_RULES.find((r) => r.regex.test(normTok));
    if (catHit && !category) {
      category = catHit.category;
      chips.push({ kind: 'category', value: catHit.category, label: catHit.label });
      continue;
    }

    // 3d. Cuisine
    const cuHit = CUISINE_INTENT_RULES.find((r) => r.regex.test(normTok));
    if (cuHit && !cuisine) {
      cuisine = cuHit.cuisine;
      chips.push({ kind: 'cuisine', value: cuHit.cuisine, label: cuHit.label });
      continue;
    }

    // 3e. Station (僅在多詞意圖查詢才搶先拆為 station 晶片，避免干擾單一詞搜尋)
    if (tokens.length >= 2 || chips.length > 0) {
      const stHit = stationByNorm.get(normTok);
      if (stHit && !station) {
        station = stHit;
        chips.push({ kind: 'station', value: stHit.name, label: `🚉 ${stHit.name}` });
        continue;
      }
      // 3f. Prefecture
      const prefHit = allPrefs.find((p) => normalizeSearchText(p) === normTok || normalizeSearchText(p).replace(/[都府縣]$/, '') === normTok);
      if (prefHit && !prefecture && !station) {
        prefecture = prefHit;
        region = PREFECTURE_TO_REGION[prefHit];
        chips.push({ kind: 'prefecture', value: prefHit, label: `📍 ${prefHit}` });
        continue;
      }
    }

    leftoverTokens.push(rawTok);
  }

  // 僅當至少解析出 2 個條件，或有明確時間／步行／情境／特徵意圖晶片時，才視為自然語言智慧搜尋
  const hasStructuredIntent = chips.some((c) => ['walk', 'targetHour', 'openNow', 'scene', 'feature'].includes(c.kind));
  const isSmart = chips.length >= 2 || (chips.length >= 1 && hasStructuredIntent);

  return {
    isSmart,
    rawQuery: input,
    remainingQuery: leftoverTokens.join(' ').trim(),
    station,
    prefecture,
    region,
    category,
    brand,
    cuisine,
    walkMaxMinutes,
    openNow,
    targetHourJst,
    contextScene,
    features,
    chips
  };
}
