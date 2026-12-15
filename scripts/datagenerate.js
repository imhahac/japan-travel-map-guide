import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import csv from 'csv-parser';
import { Readable } from 'stream';
import { buildAuthoritativeStationMaster, isInvalidStationName, normalizeStationName, PRECISE_STATION_COORDS } from './core/station_anchors.js';
import { calculateDistance, calculateWalkingMinutes } from './core/geo.js';
import { detectCoordinateClusters } from './core/validator.js';
import { normalizePrefecture, normalizeRegion } from '../src/utils/search.js';
import { ALL_SHARD_IDS, getShardIdForSpot } from '../src/utils/shards.js';
import { extractSpotFeatures } from '../src/utils/features.js';
import { normalizeCuisineType, usesCuisineTier3 } from '../src/constants/taxonomy.js';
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

function getSubcategory(category, brand = '', name = '') {
  if (category === '飯店' || /東橫|APA|Hotel|飯店/i.test(brand)) {
    return '商務飯店';
  }
  if (category === '購物藥妝') {
    if (/UNIQLO|優衣庫|ユニクロ|服飾|GU/i.test(brand) || /UNIQLO|優衣庫|ユニクロ/i.test(name)) {
      return '流行服飾';
    }
    if (/DAISO|大創|ダイソー|百円|百元|Standard Products|THREEPPY/i.test(brand) || /DAISO|大創|ダイソー/i.test(name)) {
      return '平價百貨';
    }
    if (/MUJI|無印良品|LOFT|ロフト|3COINS|スリーコインズ|生活雜貨|文具/i.test(brand) || /MUJI|無印良品|LOFT|ロフト|3COINS/i.test(name)) {
      return '生活雜貨';
    }
    if (
      /Bic|Camera|友都八喜|Yodobashi|Kojima|Sofmap|ビック|ヨドバシ|コジマ|ソフマップ/i.test(brand) ||
      /Bic|Camera|友都八喜|Yodobashi|Kojima|Sofmap|ビック|ヨドバシ|コジマ|ソフマップ/i.test(name)
    ) {
      return '3C家電';
    }
    return '藥妝量販';
  }
  if (category === '美食餐廳') {
    if (/しゃぶ葉|涮乃葉|syabuyo|鍋物|涮涮鍋|壽喜燒|しゃぶしゃぶ|温野菜/i.test(brand) || /しゃぶ葉|涮乃葉|鍋物|涮涮鍋|壽喜燒|しゃぶしゃぶ/i.test(name)) return '鍋物料理';
    if (/敘敘苑|叙々苑|游玄亭|燒肉|焼肉/i.test(brand) || /叙々苑|燒肉|焼肉/i.test(name)) return '燒肉';
    if (/吉野家|松屋|すき家|なか卯|牛丼/i.test(brand) || /牛丼|なか卯/i.test(name)) return '牛丼';
    if (/丸亀製麺|丸龜製麵|はなまるうどん|烏龍麵|うどん/i.test(brand) || /烏龍麵|うどん|丸亀製麺/i.test(name)) return '烏龍麵';
    if (/てんや|天丼|Tenya/i.test(brand) || /天丼|てんや/i.test(name)) return '天丼・炸物';
    if (/一蘭|一風堂|六厘舎|舎鈴|AFURI|神座|拉麵|ラーメン/i.test(brand) || /拉麵|ラーメン|六厘舎|舎鈴|AFURI|神座/i.test(name)) return '拉麵';
    if (/壽司郎|藏壽司|はま寿司|濱壽司|Hama|スシロー|くら寿司|壽司/i.test(brand) || /壽司|スシ|寿司/i.test(name)) return '壽司';
    if (/やよい軒|大戶屋|定食|彌生軒|ねぎし|牛たん/i.test(brand) || /定食|彌生軒|ねぎし/i.test(name)) return '定食';
    if (/薩莉亞|サイゼリヤ/i.test(brand) || /サイゼリヤ/i.test(name)) return '家庭餐廳';
    if (/Shake\s*Shack|Wendy|First\s*Kitchen|ファーストキッチン|ウェンディーズ/i.test(brand) || /Shake\s*Shack|Wendy|First\s*Kitchen/i.test(name)) return '漢堡輕食';
    if (/客美多|藍瓶|Blue\s*Bottle|咖啡|珈琲|コメダ/i.test(brand) || /咖啡|珈琲|コメダ|Blue\s*Bottle/i.test(name)) return '咖啡';
    return '平價美食';
  }
  if (category === '米其林餐廳') {
    if (/三星|3\s*star/i.test(brand) || /三星/.test(name)) return '米其林三星';
    if (/二星|2\s*star/i.test(brand) || /二星/.test(name)) return '米其林二星';
    if (/一星|1\s*star/i.test(brand) || /一星/.test(name)) return '米其林一星';
    if (/必比登|bib/i.test(brand) || /必比登/.test(name)) return '必比登推介';
    return '米其林入選';
  }
  if (category === 'Tabelog名店') {
    if (/金賞|gold/i.test(brand) || /金賞|gold/i.test(name)) return 'Award 金賞';
    if (/銀賞|silver/i.test(brand) || /銀賞|silver/i.test(name)) return 'Award 銀賞';
    if (/銅賞|bronze/i.test(brand) || /銅賞|bronze/i.test(name)) return 'Award 銅賞';
    return '百名店';
  }
  if (category === '便利商店' || /7-Eleven|FamilyMart|Lawson/i.test(brand)) {
    return '連鎖超商';
  }
  return '特色精選';
}

const OVERSEAS_ADDRESS_REGEX = /(上海市|苏州市|无锡市|无锡|杭州市|杭州|北京市|广州市|深圳市|南京市|成都市|武汉市|重庆市|天津市|青岛市|大连市|厦门市|宁波市|佛山市|东莞市|台北市|新北市|台中市|高雄市|香港|澳門|新加坡|Philippines|Indonesia|Thailand|Vietnam|Malaysia|Hong Kong|Kowloon|Manila|Jakarta|Singapore|Taiwan|China)/i;

function normalizeSpot(row, fallbackCategory = '飯店') {
  const latLng = (row.Coordinates || row.coordinates || '').split(',').map(s => parseFloat(s.trim()));
  const lat = !isNaN(latLng[0]) ? latLng[0] : parseFloat(row.lat);
  const lng = !isNaN(latLng[1]) ? latLng[1] : parseFloat(row.lng);

  // 嚴格守門：拒絕缺漏或超出日本國土範圍的座標（不再靜默回退至東京車站）
  if (isNaN(lat) || isNaN(lng) || lat < 24 || lat > 46 || lng < 122 || lng > 146) {
    return null;
  }

  const rawTags = row.Tags || row.tags || '';
  const tags = typeof rawTags === 'string'
    ? rawTags.split(/[,，]/).map(t => t.trim()).filter(Boolean)
    : (Array.isArray(rawTags) ? rawTags : []);

  const walkMin = parseInt(row.WalkMinutes || row.walkMinutes || 5, 10);
  const category = row.Category || row.category || fallbackCategory;
  const brand = row.Brand || row.brand || '';
  const name = row.Name || row.name || '未命名地點';
  const subcategory = row.Subcategory || row.subcategory || getSubcategory(category, brand, name);
  const address = row.Address || row.address || '';

  // 過濾誤抓之海外門市（如中國上海/蘇州薩莉亞等）
  if (OVERSEAS_ADDRESS_REGEX.test(address) || OVERSEAS_ADDRESS_REGEX.test(name)) {
    return null;
  }

  const canonicalPrefecture = normalizePrefecture(row.Prefecture || row.prefecture || '', address, name, lat, lng);
  const canonicalRegion = normalizeRegion(row.Region || row.region || '', canonicalPrefecture);

  const rawName = row.Name || row.name || '未命名地點';
  const fallbackId = `spot-${crypto.createHash('sha1').update(`${category}|${rawName}|${lat}|${lng}`).digest('hex').slice(0, 10)}`;

  const notesVal = row.Notes || row.notes || '';
  const rawHours =
    normalizeOpeningHoursText(row.OpeningHours || row.openingHours || row.hours || '') ||
    extractHoursFromLegacyNotes(notesVal, tags);

  return {
    id: String(row.ID || row.id || fallbackId),
    category: category,
    subcategory: subcategory,
    brand: brand,
    name: rawName,
    nameJa: row.NameJa || row.nameJa || row.Name || row.name || '',
    region: canonicalRegion,
    prefecture: canonicalPrefecture,
    nearestStation: row.NearestStation || row.nearestStation || '鄰近車站',
    stationLine: row.StationLine || row.stationLine || '',
    stationAccess: row.StationAccess || row.stationAccess || `步行約 ${walkMin} 分鐘`,
    walkMinutes: isNaN(walkMin) ? 5 : walkMin,
    address: row.Address || row.address || '',
    coordinates: `${lat}, ${lng}`,
    lat: lat,
    lng: lng,
    phone: row.Phone || row.phone || '',
    openingHours: rawHours,
    googlePlaceId: String(row.GooglePlaceId || row.googlePlaceId || '').trim(),
    bookingUrl: row.BookingUrl || row.bookingUrl || '',
    googleMapUrl: (() => {
      const existing = row.GoogleMapUrl || row.googleMapUrl || '';
      const nameStr = (row.NameJa || row.nameJa || row.Name || row.name || '').trim();
      const addrStr = (row.Address || row.address || '').trim().replace(/〒?\s*\d{3}[-－]?\d{4}\s*/g, '');
      const isLegacyCoordUrl = /^https?:\/\/(www\.)?google\.com\/maps\/search\/\?api=1&query=[0-9.-]+,[0-9.-]+$/i.test(existing);
      if (!existing || isLegacyCoordUrl) {
        const q = nameStr && addrStr ? `${nameStr} ${addrStr}` : (nameStr || addrStr || `${lat},${lng}`);
        return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q.replace(/[\u3000\s]+/g, ' ').trim())}`;
      }
      return existing;
    })(),
    imageUrl: row.ImageUrl || row.imageUrl || (Array.isArray(row.images) ? row.images[0] : '') || '',
    images: Array.isArray(row.images) ? row.images : (row.ImageUrl ? [row.ImageUrl] : []),
    tags: tags,
    features: extractSpotFeatures({ name, tags, openingHours: rawHours, notes: notesVal }),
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
    ['hanamaru_seed.json', '美食餐廳', 'Hanamaru Udon spots'],
    ['marugame_seed.json', '美食餐廳', 'Marugame Seimen spots'],
    ['michelin_seed.json', '米其林餐廳', 'MICHELIN Guide Japan restaurants'],
    ['tabelog_seed.json', 'Tabelog名店', 'Tabelog Award & Hyakumeiten restaurants'],
    ['convenience_seed.json', '便利商店', 'convenience store spots'],
    ['uniqlo_seed.json', '購物藥妝', 'UNIQLO spots'],
    ['muji_seed.json', '購物藥妝', 'MUJI spots'],
    ['3coins_seed.json', '購物藥妝', '3COINS spots'],
    ['loft_seed.json', '購物藥妝', 'LOFT spots'],
    ['daiso_seed.json', '購物藥妝', 'DAISO spots'],
    ['custom_spots.json', '美食餐廳', 'custom spots']
  ];

  console.log('📦 Loading local seed datasets...');
  for (const [filename, defaultCategory, label] of seedSources) {
    const filePath = path.join(outputDir, filename);
    if (fs.existsSync(filePath)) {
      const items = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      items.forEach(item => upsertSpot(item, item.category || defaultCategory));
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
    merged.features = extractSpotFeatures(merged);
    return merged;
  });
  if (skippedCount > 0) {
    console.log(`🧹 Filtered out ${skippedCount} invalid/overseas records.`);
  }

  console.log(`Total active spots: ${allSpots.length}`);

  const clusterAlerts = detectCoordinateClusters(allSpots, 5);
  if (clusterAlerts.length > 0) {
    console.warn(`⚠️ 偵測到 ${clusterAlerts.length} 組單一品牌同點座標異常聚集 (>= 5 筆):`, clusterAlerts);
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
        if (!spot.walkMinutes || spot.walkMinutes > 8) {
          spot.walkMinutes = calcMin;
          spot.stationAccess = `鄰近 ${matchedStation.name} 步行約 ${spot.walkMinutes} 分鐘`;
        }
      }
    } else {
      // True suburban or regional location far from major stations
      spot.nearestStation = '周邊生活圈';
      if (spot.walkMinutes > 30 || isNaN(spot.walkMinutes)) {
        spot.walkMinutes = 15;
      }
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

  // Only export genuine stations with spots or registered in master
  const stations = Array.from(stationStats.values())
    .filter(st => !isInvalidStationName(st.name) && (st.count > 0 || PRECISE_STATION_COORDS[st.name]))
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
  fs.mkdirSync(publicShardsDir, { recursive: true });

  const shardsMap = {};
  for (const shardId of ALL_SHARD_IDS) {
    shardsMap[shardId] = [];
  }

  const categoryCounts = { all: allSpots.length };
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
    cu: { map: new Map(), list: [] }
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
    const { coordinates: _c, images: _imgs, ...rawSlim } = spot;
    // 移除空字串、空陣列與重複 nameJa，降低分片下載與行動端記憶體峰值（嚴格保留 id/name/category/prefecture/region/lat/lng/shard）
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

    // Compact v2 dictionary-indexed tuple for fast cross-shard search:
    // [id, name, nameJa, brandIdx, categoryIdx, prefIdx, stationIdx, walkMinutes, lat, lng, shardIdx, cuisineIdx]
    searchLite.push([
      spot.id,
      spot.name,
      spot.nameJa && spot.nameJa !== spot.name ? spot.nameJa : '',
      internStr(dictBuilders.b, spot.brand || ''),
      internStr(dictBuilders.c, spot.category || ''),
      internStr(dictBuilders.p, spot.prefecture || ''),
      internStr(dictBuilders.st, spot.nearestStation || ''),
      spot.walkMinutes || 0,
      Number(spot.lat.toFixed(5)),
      Number(spot.lng.toFixed(5)),
      internStr(dictBuilders.sh, shardId),
      internStr(dictBuilders.cu, spot.cuisine || '')
    ]);
  }

  const shardCounts = {};
  for (const shardId of ALL_SHARD_IDS) {
    const list = shardsMap[shardId];
    shardCounts[shardId] = list.length;
    fs.writeFileSync(path.join(publicShardsDir, `${shardId}.json`), JSON.stringify(list), 'utf8');
  }

  // Lean stations list without massive spotIds arrays for meta_index.json
  const leanStations = stations.map(({ spotIds: _sids, ...rest }) => rest);

  const metaIndex = {
    version: 2,
    generatedAt: new Date().toISOString(),
    totalSpots: allSpots.length,
    categoryCounts,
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
      cu: dictBuilders.cu.list
    },
    r: searchLite
  };
  const searchLiteOut = path.join(publicDataDir, 'search_lite.json');
  fs.writeFileSync(searchLiteOut, JSON.stringify(searchLitePayload), 'utf8');

  console.log(`📦 Generated public/data sharded assets:
  - meta_index.json: ${(fs.statSync(metaOut).size / 1024).toFixed(1)} KB
  - search_lite.json: ${(fs.statSync(searchLiteOut).size / 1024).toFixed(1)} KB
  - 8 shards in public/data/shards/: ${JSON.stringify(shardCounts)}`);

  console.log(`✅ Data generation complete! Saved:
  - Spots: ${spotsOut}
  - Stations: ${stationsOut}
  - Station Master: ${stationMasterOut}`);
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});
