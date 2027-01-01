import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import crypto from 'crypto';
import csv from 'csv-parser';
import { Readable } from 'stream';
import { buildAuthoritativeStationMaster, isInvalidStationName, normalizeStationName, PRECISE_STATION_COORDS } from './core/station_anchors.js';
import { calculateDistance, calculateWalkingMinutes } from './core/geo.js';
import { detectCoordinateClusters, detectCrossBrandCentroidStacks, validateSpotsBatch } from './core/validator.js';
import { sanitizeAddressText, stripHtmlAndEntities } from './core/geocoder.js';
import { normalizePrefecture, normalizeRegion } from '../src/utils/search.js';
import { ALL_SHARD_IDS, getShardIdForSpot } from '../src/utils/shards.js';
import { extractSpotFeatures } from '../src/utils/features.js';
import { determineSubcategory, normalizeCuisineType, usesCuisineTier3 } from '../src/constants/taxonomy.js';
import {
  OSM_CACHE_PATH,
  PLACE_ID_CACHE_PATH,
  readJsonCacheSafe,
  normalizeOpeningHoursText,
  extractHoursFromLegacyNotes,
  mergeSpotEnrichments
} from './core/enrichment_merger.js';

const SHEET_ID = process.env.SHEET_ID || '';
const GID = process.env.GID || '0';
const TAB_GIDS = {
  '飯店': process.env.GID_HOTEL || GID,
  '美食餐廳': process.env.GID_FOOD || '',
  '米其林餐廳': process.env.GID_MICHELIN || '',
  'Tabelog名店': process.env.GID_TABELOG || '',
  '便利商店': process.env.GID_CONVENIENCE || '',
  '購物藥妝': process.env.GID_SHOPPING || ''
};

const outputDir = path.resolve('src/data');
if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

async function fetchSheetCsv(sheetId, gid) {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching gid ${gid}`);
  const contentType = res.headers.get('content-type') || '';
  const body = await res.text();
  if (/text\/html/i.test(contentType) || body.trimStart().startsWith('<')) {
    throw new Error(`Google Sheet gid ${gid} returned HTML instead of CSV (check sharing visibility)`);
  }
  return body;
}

function parseCsv(csvText) {
  return new Promise((resolve, reject) => {
    const results = [];
    Readable.from(csvText)
      .pipe(csv())
      .on('data', (data) => results.push(data))
      .on('end', () => resolve(results))
      .on('error', reject);
  });
}

const OVERSEAS_ADDRESS_REGEX = /(上海市|苏州市|无锡市|无锡|杭州市|杭州|北京市|广州市|深圳市|南京市|成都市|武汉市|重庆市|天津市|青岛市|大连市|厦门市|宁波市|佛山市|东莞市|台北市|新北市|台中市|高雄市|香港|澳門|新加坡|Philippines|Indonesia|Thailand|Vietnam|Malaysia|Hong Kong|Kowloon|Manila|Jakarta|Singapore|Taiwan|China)/i;

const CLOSURE_NAME_REGEX = /([\r\n]+\s*[（(][^）)]*(?:休業|閉店|休業中)[^）)]*[）)]|[（(](?:臨時休業中?|一時閉店中?)[）)]|\s*※[^※\r\n]*(?:閉店|休業|オープン)[^\r\n]*)/;

function sanitizeClosureStatus(rawName, rawNotes = '') {
  const nameStr = String(rawName || '未命名地點').replace(/[\r\n]+/g, ' ').trim();
  const match = nameStr.match(CLOSURE_NAME_REGEX);
  let cleanName = nameStr;
  let status = 'open_business';
  let statusNote = '';

  if (match) {
    const notice = match[1].replace(/[\r\n]+/g, ' ').replace(/^[（(\s]+|[）)\s]+$/g, '').trim();
    cleanName = nameStr.replace(match[0], '').replace(/\s+/g, ' ').trim() || nameStr;
    statusNote = notice;
    if (/閉店予定|閉鎖予定/.test(notice)) {
      status = 'closing_soon';
    } else if (/一時閉店|臨時休業|休業中/.test(notice)) {
      status = 'temp_closed';
    }
  } else if (/一時閉店|臨時休業/.test(String(rawNotes || ''))) {
    status = 'temp_closed';
    statusNote = '官網標示暫時休業，出發前請確認營業狀態';
  }
  return { cleanName, status, statusNote };
}

function normalizeSpot(row, fallbackCategory = '飯店') {
  const latLng = (row.Coordinates || row.coordinates || '').split(',').map(s => parseFloat(s.trim()));
  const lat = !isNaN(latLng[0]) ? latLng[0] : parseFloat(row.lat);
  const lng = !isNaN(latLng[1]) ? latLng[1] : parseFloat(row.lng);

  // 嚴格守門：拒絕缺漏或超出日本國土範圍的座標（對齊 validator.js maxLng: 146.5）
  if (isNaN(lat) || isNaN(lng) || lat < 24 || lat > 46 || lng < 122 || lng > 146.5) {
    return null;
  }

  const rawTags = row.Tags || row.tags || '';
  const tags = typeof rawTags === 'string'
    ? rawTags.split(/[,，]/).map(t => t.trim()).filter(Boolean)
    : (Array.isArray(rawTags) ? rawTags : []);

  const rawWalk = row.WalkMinutes ?? row.walkMinutes;
  const parsedWalk = rawWalk === '' || rawWalk === null || rawWalk === undefined ? NaN : parseInt(rawWalk, 10);
  const walkMin = Number.isFinite(parsedWalk) && parsedWalk >= 0 ? parsedWalk : null;
  const category = row.Category || row.category || fallbackCategory;
  const brand = row.Brand || row.brand || '';
  const { cleanName, status, statusNote } = sanitizeClosureStatus(row.Name || row.name || '未命名地點', row.Notes || row.notes || '');
  const { cleanName: cleanNameJa } = sanitizeClosureStatus(row.NameJa || row.nameJa || cleanName, '');
  const subcategory = row.Subcategory || row.subcategory || determineSubcategory(category, brand, cleanName);
  const address = sanitizeAddressText(row.Address || row.address || '');

  // 過濾誤抓之海外門市（僅對地址檢測，或當地址非日本郵遞區號/都道府縣時才檢查店名，避免誤殺「錦福 香港美食」等東京餐廳）
  const hasJapaneseAddress = /(〒?\s*\d{3}[-－]?\d{4}|北海道|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|埼玉県|千葉県|東京都|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|愛知県|三重県|滋賀県|京都府|大阪府|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県)/.test(address);
  if (OVERSEAS_ADDRESS_REGEX.test(address) || (!hasJapaneseAddress && OVERSEAS_ADDRESS_REGEX.test(cleanName))) {
    return null;
  }

  const canonicalPrefecture = normalizePrefecture(row.Prefecture || row.prefecture || '', address, cleanName, lat, lng);
  const canonicalRegion = normalizeRegion(row.Region || row.region || '', canonicalPrefecture);

  const fallbackId = `spot-${crypto.createHash('sha1').update(`${category}|${cleanName}|${lat}|${lng}`).digest('hex').slice(0, 10)}`;

  const notesVal = stripHtmlAndEntities(row.Notes || row.notes || '');
  const rawHours =
    normalizeOpeningHoursText(row.OpeningHours || row.openingHours || row.hours || '') ||
    extractHoursFromLegacyNotes(notesVal, tags);

  // Policy A+: 移除所有未授權第三方 CDN 熱連結圖片（含 Unsplash、Tabelog、米其林、飯店官網 CDN），
  // 徹底消除熱連結封鎖／版權與 ToS 風險，前端以品牌色視覺卡片呈現並保留 bookingUrl 供使用者直達官網檢視。
  const cleanImageUrl = '';
  const cleanImages = [];

  // 座標溯源與精度中繼資料（依資料來源推斷預設層級，爬蟲寫入之已驗證欄位優先）
  const idStr = String(row.ID || row.id || fallbackId);
  const inferCoordMeta = () => {
    if (row.coordSource && row.coordPrecision) {
      return {
        coordSource: String(row.coordSource),
        coordPrecision: String(row.coordPrecision),
        ...(row.coordVerifiedAt ? { coordVerifiedAt: String(row.coordVerifiedAt) } : {})
      };
    }
    if (/^convenience-(fm|lw)-/.test(idStr)) {
      return { coordSource: 'osm_node', coordPrecision: 'building' };
    }
    if (/^convenience-711-/.test(idStr) || /^toyoko-/.test(idStr) || /^apa-/.test(idStr) || /^hotel-superhotel-/.test(idStr)) {
      return { coordSource: 'official_api', coordPrecision: 'building' };
    }
    const ld = (String(lat).split('.')[1] || '').length;
    const gd = (String(lng).split('.')[1] || '').length;
    if (ld <= 4 && gd <= 4) {
      return { coordSource: 'legacy_coarse', coordPrecision: 'estimated' };
    }
    if (/^(tabelog|michelin)-/.test(idStr)) {
      return { coordSource: 'geocoded_verified', coordPrecision: 'block' };
    }
    return { coordSource: 'official_or_gsi', coordPrecision: 'block' };
  };
  const coordMeta = inferCoordMeta();

  return {
    id: idStr,
    category: category,
    subcategory: subcategory,
    brand: brand,
    name: cleanName,
    nameJa: cleanNameJa,
    status,
    ...(statusNote ? { statusNote } : {}),
    region: canonicalRegion,
    prefecture: canonicalPrefecture,
    nearestStation: row.NearestStation || row.nearestStation || '鄰近車站',
    stationLine: row.StationLine || row.stationLine || '',
    stationAccess: row.StationAccess || row.stationAccess || (walkMin !== null ? `步行約 ${walkMin} 分鐘` : ''),
    walkMinutes: walkMin,
    address,
    coordinates: `${lat}, ${lng}`,
    lat: lat,
    lng: lng,
    ...coordMeta,
    phone: row.Phone || row.phone || '',
    openingHours: rawHours,
    googlePlaceId: String(row.GooglePlaceId || row.googlePlaceId || '').trim(),
    bookingUrl: /^https?:\/\//i.test(String(row.BookingUrl || row.bookingUrl || '').trim()) ? String(row.BookingUrl || row.bookingUrl || '').trim() : '',
    googleMapUrl: (() => {
      const existingRaw = String(row.GoogleMapUrl || row.googleMapUrl || '').trim();
      const existing = /^https?:\/\//i.test(existingRaw) ? existingRaw : '';
      const nameStr = (row.NameJa || row.nameJa || row.Name || row.name || '').trim();
      const addrStr = address.replace(/〒?\s*\d{3}[-－]?\d{4}\s*/g, '');
      const isLegacyCoordUrl = /^https?:\/\/(www\.)?google\.com\/maps\/search\/\?api=1&query=[0-9.-]+,[0-9.-]+$/i.test(existing);
      if (!existing || isLegacyCoordUrl) {
        const q = nameStr && addrStr ? `${nameStr} ${addrStr}` : (nameStr || addrStr || `${lat},${lng}`);
        return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q.replace(/[\u3000\s]+/g, ' ').trim())}`;
      }
      return existing;
    })(),
    imageUrl: cleanImageUrl,
    images: cleanImages,
    tags: tags,
    features: extractSpotFeatures({
      name: cleanName,
      category,
      brand,
      tags,
      openingHours: rawHours,
      notes: notesVal
    }),
    notes: notesVal
  };
}

async function generate() {
  console.log('=== Japan Travel Map Guide: Data Generator ===');
  const spotById = new Map();
  let skippedCount = 0;

  const upsertSpot = (raw, fallbackCategory) => {
    const normalized = normalizeSpot(raw, fallbackCategory);
    if (!normalized) {
      skippedCount++;
      return;
    }
    spotById.set(normalized.id, normalized);
  };

  // 1. 先載入全部本地種子資料，避免 Google Sheet 僅有部分分頁時靜默清空全站資料
  const seedSources = [
    ['toyoko_seed.json', '飯店', 'Toyoko Inn hotels'],
    ['apa_seed.json', '飯店', 'APA hotels'],
    ['superhotel_seed.json', '飯店', 'Super Hotel hotels'],
    ['dormyinn_seed.json', '飯店', 'Dormy Inn & Onyado Nono hotels'],
    ['shopping_seed.json', '購物藥妝', 'shopping & drugstore spots'],
    ['dining_seed.json', '美食餐廳', 'dining & restaurant spots'],
    ['matsufuji_seed.json', '美食餐廳', 'Matsufuji (六厘舎 / 舎鈴) spots'],
    ['syabuyo_seed.json', '美食餐廳', 'Syabuyo (しゃぶ葉) spots'],
    ['wendys_seed.json', '美食餐廳', "Wendy's First Kitchen spots"],
    ['negishi_seed.json', '美食餐廳', 'Negishi (ねぎし) spots'],
    ['afuri_seed.json', '美食餐廳', 'AFURI ramen spots'],
    ['jojoen_seed.json', '美食餐廳', 'Jojoen (敘敘苑) yakiniku spots'],
    ['kamukura_seed.json', '美食餐廳', 'Kamukura (神座拉麵) spots'],
    ['bluebottle_seed.json', '美食餐廳', 'Blue Bottle Coffee spots'],
    ['tenya_seed.json', '美食餐廳', 'Tenya spots'],
    ['nakau_seed.json', '美食餐廳', 'Nakau spots'],
    ['yoshinoya_seed.json', '美食餐廳', 'Yoshinoya (吉野家) official spots'],
    ['hanamaru_seed.json', '美食餐廳', 'Hanamaru Udon spots'],
    ['marugame_seed.json', '美食餐廳', 'Marugame Seimen spots'],
    ['michelin_seed.json', '米其林餐廳', 'MICHELIN Guide Japan restaurants'],
    ['tabelog_seed.json', 'Tabelog名店', 'Tabelog Award & Hyakumeiten restaurants'],
    ['convenience_seed.json', '便利商店', 'convenience store spots'],
    ['7eleven_seed.json', '便利商店', '7-Eleven station-circle stores'],
    ['uniqlo_seed.json', '購物藥妝', 'UNIQLO spots'],
    ['muji_seed.json', '購物藥妝', 'MUJI spots'],
    ['3coins_seed.json', '購物藥妝', '3COINS spots'],
    ['loft_seed.json', '購物藥妝', 'LOFT spots'],
    ['daiso_seed.json', '購物藥妝', 'DAISO spots'],
    ['taxfree_shopping_seed.json', '購物藥妝', 'tax-free friendly chains, outlets & sports stores'],
    ['alpen_seed.json', '購物藥妝', 'Alpen Group (Sports DEPO / GOLF5 / Outdoors) spots'],
    ['custom_spots.json', '美食餐廳', 'custom spots']
  ];

  const hasOfficialYoshinoya = fs.existsSync(path.join(outputDir, 'yoshinoya_seed.json'));

  console.log('📦 Loading local seed datasets...');
  for (const [filename, defaultCategory, label] of seedSources) {
    const filePath = path.join(outputDir, filename);
    if (fs.existsSync(filePath)) {
      const items = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      items.forEach(item => {
        if (hasOfficialYoshinoya && /^dining-yosh-[a-z-]+$/i.test(String(item.id || ''))) return;
        upsertSpot(item, item.category || defaultCategory);
      });
      console.log(`Loaded ${items.length} ${label} from ${filename}.`);
    }
  }

  // 2. 若有設定 Google Sheet，再以 ID Upsert 合併（優先覆蓋同 ID 項目或新增自訂點位）
  if (SHEET_ID) {
    console.log(`📡 Merging Google Sheet ID: ${SHEET_ID}`);
    for (const [category, gid] of Object.entries(TAB_GIDS)) {
      if (!gid) continue;
      try {
        console.log(`Fetching tab [${category}] (gid: ${gid})...`);
        const csvText = await fetchSheetCsv(SHEET_ID, gid);
        const rows = await parseCsv(csvText);
        console.log(`  Parsed ${rows.length} rows from [${category}].`);
        rows.forEach(r => {
          if (r.Name || r.name) {
            upsertSpot(r, category);
          }
        });
      } catch (err) {
        console.warn(`  Failed to fetch tab [${category}]:`, err.message);
      }
    }
  }

  const osmCache = readJsonCacheSafe(OSM_CACHE_PATH, {});
  const placeIdCache = readJsonCacheSafe(PLACE_ID_CACHE_PATH, {});
  const osmCount = Object.keys(osmCache).length;
  const pidCount = Object.keys(placeIdCache).length;
  if (osmCount > 0 || pidCount > 0) {
    console.log(`🔗 Applying enrichment caches (OSM entries: ${osmCount}, Google Place IDs: ${pidCount})...`);
  }

  const allSpots = Array.from(spotById.values()).map((s) => {
    const merged = mergeSpotEnrichments(s, osmCache, placeIdCache);
    merged.features = extractSpotFeatures(merged, { forceRecompute: true });
    return merged;
  });
  if (skippedCount > 0) {
    console.log(`🧹 Filtered out ${skippedCount} invalid/overseas records.`);
  }

  console.log(`Total active spots: ${allSpots.length}`);

  const batchValidation = validateSpotsBatch(allSpots);
  if (batchValidation.invalidCount > 0) {
    console.warn(`⚠️ Schema validation flagged ${batchValidation.invalidCount} spots (sample: ${batchValidation.invalidItems[0]?.item?.id}: ${batchValidation.invalidItems[0]?.errors?.join(', ')})`);
  }

  const clusterAlerts = detectCoordinateClusters(allSpots, 5);
  if (clusterAlerts.length > 0) {
    console.warn(`⚠️ 偵測到 ${clusterAlerts.length} 組單一品牌同點座標異常聚集 (>= 5 筆):`, clusterAlerts);
  }
  const crossStacks = detectCrossBrandCentroidStacks(allSpots, 4);
  if (crossStacks.length > 0) {
    console.warn(`⚠️ 偵測到 ${crossStacks.length} 組跨品牌不同地址同點堆疊 (疑似質心退回):`, crossStacks);
  }

  // Build Authoritative Station Master (Fixed physical coordinates, no dynamic averaging!)
  const stationMaster = buildAuthoritativeStationMaster(allSpots);
  const seedFallbackCount = Array.from(stationMaster.values()).filter(s => String(s.source || '').startsWith('seed_hotel')).length;
  console.log(`🏛️ Built authoritative station master with ${stationMaster.size} physical stations (seed_hotel fallback: ${seedFallbackCount}).`);

  const stationsList = Array.from(stationMaster.values());
  const stationStats = new Map();

  stationsList.forEach(st => {
    stationStats.set(st.name, {
      name: st.name,
      prefecture: st.prefecture,
      region: st.region,
      line: st.line || '',
      lat: Number(st.lat.toFixed(6)),
      lng: Number(st.lng.toFixed(6)),
      count: 0,
      hotelCount: 0,
      foodCount: 0,
      spotIds: []
    });
  });

  // Re-verify and associate each spot with its genuine walking life circle (<= 2500m)
  let stationLinkedCount = 0;
  let suburbanCount = 0;

  allSpots.forEach(spot => {
    spot.nearestStation = normalizeStationName(spot.nearestStation);
    let matchedStation = null;

    // 1. Check if existing nearestStation is valid and physically close (<= 600m)
    let existingDist = Infinity;
    if (spot.nearestStation && !isInvalidStationName(spot.nearestStation) && stationStats.has(spot.nearestStation)) {
      const targetStation = stationStats.get(spot.nearestStation);
      existingDist = calculateDistance(targetStation.lat, targetStation.lng, spot.lat, spot.lng);
      if (existingDist <= 600) {
        matchedStation = targetStation;
      }
    }

    // 2. Find the physically closest station across the entire network
    let minDistance = Infinity;
    let closestCandidate = null;

    for (const st of stationsList) {
      const d = calculateDistance(st.lat, st.lng, spot.lat, spot.lng);
      if (d < minDistance) {
        minDistance = d;
        closestCandidate = st;
      }
    }

    // 3. Always recalculate walkMinutes & stationAccess from authoritative station coordinates
    if (closestCandidate && minDistance <= 2500) {
      if (!matchedStation || minDistance < existingDist - 250) {
        matchedStation = stationStats.get(closestCandidate.name);
        spot.nearestStation = closestCandidate.name;
        spot.stationLine = closestCandidate.line;
        spot.walkMinutes = calculateWalkingMinutes(minDistance);
        spot.stationAccess = `鄰近 ${closestCandidate.name} 步行約 ${spot.walkMinutes} 分鐘`;
      } else {
        spot.stationLine = matchedStation.line || spot.stationLine;
        const calcMin = calculateWalkingMinutes(existingDist);
        // 500m 內之車站共構／改札直結門市（實測 1~2 分）保留官方分鐘數；其餘強制以權威座標重算
        if (!(existingDist <= 500 && Number.isFinite(spot.walkMinutes) && spot.walkMinutes >= 1 && spot.walkMinutes <= 2)) {
          spot.walkMinutes = calcMin;
        }
        spot.stationAccess = `鄰近 ${matchedStation.name} 步行約 ${spot.walkMinutes} 分鐘`;
      }
    } else {
      // True suburban or regional location far from major railway stations (>2.5km)
      spot.nearestStation = '周邊生活圈';
      spot.stationLine = '';
      spot.walkMinutes = null;
      spot.stationAccess = '郊區／大型園區（周邊 2.5km 內無主要鐵道車站）';
    }

    // 3. Link to station statistics if matched
    if (matchedStation) {
      matchedStation.count++;
      if (spot.category === '飯店') matchedStation.hotelCount++;
      if (spot.category === '美食餐廳' || spot.category === '米其林餐廳' || spot.category === 'Tabelog名店') matchedStation.foodCount++;
      matchedStation.spotIds.push(spot.id);
      stationLinkedCount++;
    } else {
      suburbanCount++;
    }
  });

  console.log(`📍 Stations linked spots: ${stationLinkedCount}, Suburban/regional spots: ${suburbanCount}`);

  // Traditional Chinese station label -> Japanese station label for Coin Locker / Google Maps queries
  const ZH_TO_JA_STATION_CHARS = [
    ['濱', '浜'], ['橫', '横'], ['廣', '広'], ['淺', '浅'], ['澀', '渋'],
    ['澤', '沢'], ['櫻', '桜'], ['邊', '辺'], ['縣', '県'], ['廳', '庁'], ['霸', '覇'],
    ['歲', '歳'], ['齋', '斎'], ['關', '関'], ['島', '島'], ['兒', '児'], ['鐵', '鉄'],
    ['國', '国'], ['體', '体'], ['樂', '楽'], ['驛', '駅'],
    ['豐', '豊'], ['條', '条'], ['寶', '宝'], ['灣', '湾'], ['繪', '絵'], ['萬', '万'],
    ['橋', '橋'], ['壽', '寿'], ['榮', '栄'], ['學', '学'], ['藥', '薬'], ['靜', '静'],
    ['鴨', '鴨'], ['鶴', '鶴'], ['巢', '巣'], ['總', '総'], ['奧', '奥'], ['藏', '蔵'],
    ['站', '駅']
  ];
  const toJapaneseStationName = (zhName = '') => {
    let out = String(zhName || '').trim();
    if (!out) return '';
    const EXACT_MAP = {
      '濱松町站': '浜松町駅', '縣廳前站': '県庁前駅', '惠比壽站': '恵比寿駅',
      '澀谷站': '渋谷駅', '淺草站': '浅草駅', '橫濱站': '横浜駅', '廣島站': '広島駅',
      '新千歲站': '新千歳駅', '千歲站': '千歳駅', '關西機場站': '関西空港駅',
      '關西機場': '関西空港', '那霸機場': '那覇空港', '福岡機場': '福岡空港',
      '心齋橋站': '心斎橋駅', '天王寺站': '天王寺駅', '龜戶站': '亀戸駅',
      '戶越站': '戸越駅', '錦糸町站': '錦糸町駅', '兩國站': '両国駅'
    };
    if (EXACT_MAP[out]) return EXACT_MAP[out];
    for (const [zh, ja] of ZH_TO_JA_STATION_CHARS) {
      out = out.replaceAll(zh, ja);
    }
    return out;
  };

  // Only export genuine stations with spots or registered in master
  const stations = Array.from(stationStats.values())
    .filter(st => !isInvalidStationName(st.name) && (st.count > 0 || PRECISE_STATION_COORDS[st.name]))
    .map(st => ({ ...st, nameJa: st.nameJa || toJapaneseStationName(st.name) }))
    .sort((a, b) => b.count - a.count);

  console.log(`Generated ${stations.length} physically verified stations for smart search & radius filtering.`);

  allSpots.forEach((spot) => {
    if (usesCuisineTier3(spot.category) && !spot.cuisine) {
      spot.cuisine = normalizeCuisineType(spot.tags, spot.genre);
    }
  });

  // Write compact JSON for src/data (used by Vitest test suites & legacy imports)
  const spotsOut = path.join(outputDir, 'spots.json');
  fs.writeFileSync(spotsOut, JSON.stringify(allSpots), 'utf8');

  const stationsOut = path.join(outputDir, 'stations.json');
  fs.writeFileSync(stationsOut, JSON.stringify(stations), 'utf8');

  const stationMasterOut = path.join(outputDir, 'station_master.json');
  fs.writeFileSync(stationMasterOut, JSON.stringify(stationsList), 'utf8');

  // ── Phase 1: Write public/data/ sharded static assets for on-demand frontend loading ──
  const publicDataDir = path.resolve('public/data');
  const publicShardsDir = path.join(publicDataDir, 'shards');
  if (fs.existsSync(publicShardsDir)) {
    fs.rmSync(publicShardsDir, { recursive: true, force: true });
  }
  fs.mkdirSync(publicShardsDir, { recursive: true });

  const shardsMap = {};
  for (const shardId of ALL_SHARD_IDS) {
    shardsMap[shardId] = [];
  }

  const categoryCounts = { all: allSpots.length };
  const prefectureCategoryCounts = {};
  const subcategoryCountsByCategory = { all: {} };
  const brandCountsByScope = { 'all::all': {} };
  const cuisineCountsByScope = {};
  const searchLite = [];

  // Build search_lite.json v2 with string interning dictionaries (cuts size by ~50%+)
  const dictBuilders = {
    b: { map: new Map(), list: [] },
    c: { map: new Map(), list: [] },
    p: { map: new Map(), list: [] },
    st: { map: new Map(), list: [] },
    sh: { map: new Map(), list: [] },
    cu: { map: new Map(), list: [] },
    sb: { map: new Map(), list: [] },
    rg: { map: new Map(), list: [] }
  };
  const internStr = (bucket, val) => {
    const str = val || '';
    const existing = bucket.map.get(str);
    if (existing !== undefined) return existing;
    const idx = bucket.list.length;
    bucket.map.set(str, idx);
    bucket.list.push(str);
    return idx;
  };

  for (const spot of allSpots) {
    const shardId = getShardIdForSpot(spot);
    const { coordinates: _c, images: _imgs, googleMapUrl: _gm, ...rawSlim } = spot;
    // 移除空字串、空陣列、重複 nameJa 與可即時合成之 googleMapUrl，減重約 29% 離線分片體積
    const slimSpot = { ...rawSlim, shard: shardId };
    if (!slimSpot.imageUrl) delete slimSpot.imageUrl;
    if (!slimSpot.phone) delete slimSpot.phone;
    if (!slimSpot.openingHours) delete slimSpot.openingHours;
    if (!slimSpot.googlePlaceId) delete slimSpot.googlePlaceId;
    if (!slimSpot.bookingUrl) delete slimSpot.bookingUrl;
    if (!slimSpot.stationAccess) delete slimSpot.stationAccess;
    if (!slimSpot.cuisine) delete slimSpot.cuisine;
    if (!slimSpot.nameJa || slimSpot.nameJa === slimSpot.name) delete slimSpot.nameJa;
    if (Array.isArray(slimSpot.tags) && slimSpot.tags.length === 0) delete slimSpot.tags;
    shardsMap[shardId].push(slimSpot);

    // Precompute counts for instant UI before shards are loaded
    categoryCounts[spot.category] = (categoryCounts[spot.category] || 0) + 1;
    if (spot.prefecture) {
      if (!prefectureCategoryCounts[spot.prefecture]) {
        prefectureCategoryCounts[spot.prefecture] = { total: 0, hotel: 0, food: 0, tabelog: 0, shop: 0, cvs: 0 };
      }
      const pc = prefectureCategoryCounts[spot.prefecture];
      pc.total += 1;
      if (spot.category === '飯店') pc.hotel += 1;
      else if (spot.category === '美食餐廳') pc.food += 1;
      else if (spot.category === 'Tabelog名店') pc.tabelog += 1;
      else if (spot.category === '購物藥妝') pc.shop += 1;
      else if (spot.category === '便利商店') pc.cvs += 1;
    }

    if (spot.subcategory) {
      subcategoryCountsByCategory.all[spot.subcategory] =
        (subcategoryCountsByCategory.all[spot.subcategory] || 0) + 1;
      if (!subcategoryCountsByCategory[spot.category]) {
        subcategoryCountsByCategory[spot.category] = {};
      }
      subcategoryCountsByCategory[spot.category][spot.subcategory] =
        (subcategoryCountsByCategory[spot.category][spot.subcategory] || 0) + 1;
    }

    if (spot.brand) {
      const scopes = [
        'all::all',
        `${spot.category}::all`,
        `all::${spot.subcategory || 'all'}`,
        `${spot.category}::${spot.subcategory || 'all'}`
      ];
      for (const sc of scopes) {
        if (!brandCountsByScope[sc]) brandCountsByScope[sc] = {};
        brandCountsByScope[sc][spot.brand] = (brandCountsByScope[sc][spot.brand] || 0) + 1;
      }
    }

    if (spot.cuisine) {
      const cScopes = [
        `${spot.category}::all`,
        `${spot.category}::${spot.subcategory || 'all'}`
      ];
      for (const sc of cScopes) {
        if (!cuisineCountsByScope[sc]) cuisineCountsByScope[sc] = {};
        cuisineCountsByScope[sc][spot.cuisine] = (cuisineCountsByScope[sc][spot.cuisine] || 0) + 1;
      }
    }

    // Compact v2 dictionary-indexed tuple for fast cross-shard search (< 3MB):
    // [id, name, nameJa, brandIdx, categoryIdx, prefIdx, stationIdx, walkMinutes, lat, lng, shardIdx, cuisineIdx, subIdx, areaIdx, regionIdx]
    const cleanAddr = String(spot.address || '').replace(/〒?\s*\d{3}[-－]?\d{4}[\s\u3000]*/g, '').trim();
    const areaMatch = cleanAddr.match(/^(北海道|東京都|(?:京都|大阪)府|[^県]+県)([^0-9\s-]{1,12}[市区町村郡])/);
    const shortArea = areaMatch ? areaMatch[2] : '';
    searchLite.push([
      spot.id,
      spot.name,
      spot.nameJa && spot.nameJa !== spot.name ? spot.nameJa : '',
      internStr(dictBuilders.b, spot.brand || ''),
      internStr(dictBuilders.c, spot.category || ''),
      internStr(dictBuilders.p, spot.prefecture || ''),
      internStr(dictBuilders.st, spot.nearestStation || ''),
      spot.walkMinutes !== null && Number.isFinite(spot.walkMinutes) ? spot.walkMinutes : null,
      Number(spot.lat.toFixed(5)),
      Number(spot.lng.toFixed(5)),
      internStr(dictBuilders.sh, shardId),
      internStr(dictBuilders.cu, spot.cuisine || ''),
      internStr(dictBuilders.sb, spot.subcategory || ''),
      internStr(dictBuilders.cw || (dictBuilders.cw = { map: new Map(), list: [] }), shortArea),
      internStr(dictBuilders.rg, spot.region || '')
    ]);
  }

  const shardCounts = {};
  for (const shardId of ALL_SHARD_IDS) {
    const list = shardsMap[shardId];
    shardCounts[shardId] = list.length;
    fs.writeFileSync(path.join(publicShardsDir, `${shardId}.json`), JSON.stringify(list), 'utf8');
  }

  // Lean stations list without massive spotIds arrays for meta_index.json
  const leanStations = stations.map(({ spotIds: _sids, ...rest }) => {
    const out = {
      name: rest.name,
      prefecture: rest.prefecture,
      region: rest.region,
      line: rest.line,
      lat: typeof rest.lat === 'number' ? Number(rest.lat.toFixed(5)) : rest.lat,
      lng: typeof rest.lng === 'number' ? Number(rest.lng.toFixed(5)) : rest.lng,
      count: rest.count
    };
    if (rest.hotelCount) out.hotelCount = rest.hotelCount;
    if (rest.foodCount) out.foodCount = rest.foodCount;
    if (rest.nameJa && rest.nameJa !== rest.name.replace(/站$/, '駅')) {
      out.nameJa = rest.nameJa;
    }
    return out;
  });

  const metaIndex = {
    version: 2,
    generatedAt: new Date().toISOString(),
    totalSpots: allSpots.length,
    categoryCounts,
    prefectureCategoryCounts,
    subcategoryCountsByCategory,
    brandCountsByScope,
    cuisineCountsByScope,
    shardCounts,
    stations: leanStations
  };

  const metaOut = path.join(publicDataDir, 'meta_index.json');
  fs.writeFileSync(metaOut, JSON.stringify(metaIndex), 'utf8');

  const searchLitePayload = {
    v: 2,
    d: {
      b: dictBuilders.b.list,
      c: dictBuilders.c.list,
      p: dictBuilders.p.list,
      st: dictBuilders.st.list,
      sh: dictBuilders.sh.list,
      cu: dictBuilders.cu.list,
      sb: dictBuilders.sb.list,
      cw: dictBuilders.cw?.list || [],
      rg: dictBuilders.rg.list
    },
    r: searchLite
  };
  const searchLiteOut = path.join(publicDataDir, 'search_lite.json');
  fs.writeFileSync(searchLiteOut, JSON.stringify(searchLitePayload), 'utf8');

  // Build Worker-safe mini-shards in public/data/api_grid/ (each cell <= ~400KB to respect 10ms CPU limit)
  const apiGridDir = path.join(publicDataDir, 'api_grid');
  if (fs.existsSync(apiGridDir)) {
    fs.rmSync(apiGridDir, { recursive: true, force: true });
  }
  fs.mkdirSync(apiGridDir, { recursive: true });

  const byCell = new Map();
  for (const spot of allSpots) {
    // 0.15° lat (~16.7km) x 0.20° lng (~18km) mini-grid cell
    const rLat = Math.floor(spot.lat / 0.15);
    const rLng = Math.floor(spot.lng / 0.2);
    const cellKey = `c_${rLat}_${rLng}`;
    let bucket = byCell.get(cellKey);
    if (!bucket) {
      bucket = {
        key: cellKey,
        minLat: spot.lat,
        maxLat: spot.lat,
        minLng: spot.lng,
        maxLng: spot.lng,
        prefs: new Set(),
        spots: []
      };
      byCell.set(cellKey, bucket);
    }
    bucket.minLat = Math.min(bucket.minLat, spot.lat);
    bucket.maxLat = Math.max(bucket.maxLat, spot.lat);
    bucket.minLng = Math.min(bucket.minLng, spot.lng);
    bucket.maxLng = Math.max(bucket.maxLng, spot.lng);
    if (spot.prefecture) bucket.prefs.add(spot.prefecture);
    bucket.spots.push({
      id: spot.id,
      name: spot.name,
      ...(spot.nameJa && spot.nameJa !== spot.name ? { nameJa: spot.nameJa } : {}),
      category: spot.category,
      ...(spot.subcategory ? { subcategory: spot.subcategory } : {}),
      ...(spot.brand ? { brand: spot.brand } : {}),
      ...(spot.cuisine ? { cuisine: spot.cuisine } : {}),
      prefecture: spot.prefecture,
      nearestStation: spot.nearestStation,
      ...(Number.isFinite(spot.walkMinutes) ? { walkMinutes: spot.walkMinutes } : {}),
      address: spot.address,
      lat: Number(spot.lat.toFixed(5)),
      lng: Number(spot.lng.toFixed(5)),
      ...(spot.openingHours ? { openingHours: spot.openingHours } : {}),
      ...(spot.phone ? { phone: spot.phone } : {}),
      ...(spot.bookingUrl ? { bookingUrl: spot.bookingUrl } : {}),
      ...(spot.googlePlaceId ? { googlePlaceId: spot.googlePlaceId } : {}),
      ...(spot.region ? { region: spot.region } : {}),
      ...(spot.status && spot.status !== 'open' ? { status: spot.status } : {}),
      ...(spot.statusNote ? { statusNote: spot.statusNote } : {}),
      ...(Array.isArray(spot.features) && spot.features.length > 0 ? { features: spot.features } : {}),
      ...(Array.isArray(spot.tags) && spot.tags.length > 0 ? { tags: spot.tags } : {})
    });
  }

  const MAX_GRID_CELL_BYTES = 380 * 1024;
  function splitCellIfOversized(key, spots, depth = 0) {
    const payload = JSON.stringify(spots);
    if (Buffer.byteLength(payload, 'utf8') <= MAX_GRID_CELL_BYTES || depth >= 4 || spots.length < 40) {
      return [{ key, spots, payload }];
    }
    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    for (const s of spots) {
      if (s.lat < minLat) minLat = s.lat;
      if (s.lat > maxLat) maxLat = s.lat;
      if (s.lng < minLng) minLng = s.lng;
      if (s.lng > maxLng) maxLng = s.lng;
    }
    const midLat = (minLat + maxLat) / 2;
    const midLng = (minLng + maxLng) / 2;
    const quads = [[], [], [], []];
    for (const s of spots) {
      const qi = (s.lat >= midLat ? 2 : 0) + (s.lng >= midLng ? 1 : 0);
      quads[qi].push(s);
    }
    const nonEmpty = quads.filter((q) => q.length > 0);
    if (nonEmpty.length <= 1) {
      // Degenerate identical coords fallback: split by index halves
      const half = Math.ceil(spots.length / 2);
      return [
        ...splitCellIfOversized(`${key}_a`, spots.slice(0, half), depth + 1),
        ...splitCellIfOversized(`${key}_b`, spots.slice(half), depth + 1)
      ];
    }
    const out = [];
    quads.forEach((q, i) => {
      if (q.length > 0) {
        out.push(...splitCellIfOversized(`${key}_q${i}`, q, depth + 1));
      }
    });
    return out;
  }

  const gridManifestCells = [];
  let maxGridKB = 0;
  for (const [key, bucket] of byCell.entries()) {
    const parts = splitCellIfOversized(key, bucket.spots, 0);
    for (const part of parts) {
      const fileName = `${part.key}.json`;
      const filePath = path.join(apiGridDir, fileName);
      fs.writeFileSync(filePath, part.payload, 'utf8');
      const sizeKB = Buffer.byteLength(part.payload, 'utf8') / 1024;
      if (sizeKB > maxGridKB) maxGridKB = sizeKB;
      let pMinLat = Infinity, pMaxLat = -Infinity, pMinLng = Infinity, pMaxLng = -Infinity;
      const pPrefs = new Set();
      for (const s of part.spots) {
        if (s.lat < pMinLat) pMinLat = s.lat;
        if (s.lat > pMaxLat) pMaxLat = s.lat;
        if (s.lng < pMinLng) pMinLng = s.lng;
        if (s.lng > pMaxLng) pMaxLng = s.lng;
        if (s.prefecture) pPrefs.add(s.prefecture);
      }
      gridManifestCells.push({
        k: part.key,
        f: fileName,
        n: part.spots.length,
        b: [
          Number(pMinLat.toFixed(4)),
          Number(pMinLng.toFixed(4)),
          Number(pMaxLat.toFixed(4)),
          Number(pMaxLng.toFixed(4))
        ],
        p: Array.from(pPrefs)
      });
    }
  }
  fs.writeFileSync(
    path.join(apiGridDir, 'manifest.json'),
    JSON.stringify({ v: 1, totalCells: gridManifestCells.length, maxCellKB: Number(maxGridKB.toFixed(1)), cells: gridManifestCells }),
    'utf8'
  );

  // Copy airports.json to public/data/ for Worker REST API & MCP Streamable HTTP
  const srcAirportsPath = path.join(outputDir, 'airports.json');
  const pubAirportsPath = path.join(publicDataDir, 'airports.json');
  if (fs.existsSync(srcAirportsPath)) {
    fs.copyFileSync(srcAirportsPath, pubAirportsPath);
  }

  console.log(`📦 Generated public/data sharded assets:
  - meta_index.json: ${(fs.statSync(metaOut).size / 1024).toFixed(1)} KB
  - search_lite.json: ${(fs.statSync(searchLiteOut).size / 1024).toFixed(1)} KB
  - api_grid mini-shards: ${gridManifestCells.length} cells (max ${maxGridKB.toFixed(1)} KB)
  - 8 shards in public/data/shards/: ${JSON.stringify(shardCounts)}`);

  console.log(`✅ Data generation complete! Saved:
  - Spots: ${spotsOut}
  - Stations: ${stationsOut}
  - Station Master: ${stationMasterOut}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  generate().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
