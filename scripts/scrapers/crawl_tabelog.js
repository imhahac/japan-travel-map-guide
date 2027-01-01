/**
 * =========================================================================
 * Tabelog 名店爬蟲 (The Tabelog Award 2026 + 食べログ百名店 72 分類)
 * =========================================================================
 * 來源：
 *   1. The Tabelog Award: https://award.tabelog.com/restaurants?utf8=%E2%9C%93&genre_id=0&prefecture_id=0
 *   2. 食べログ 百名店:   https://award.tabelog.com/hyakumeiten
 *
 * 技術架構：
 *   - tabelog.com 單店明細頁回傳 HTTP 403 WAF 阻擋，故以 award.tabelog.com 列表為唯一來源。
 *   - 依 Tabelog Store ID (tabelogId) 合併 Award 與百名店，並於同一建築物保留多店 (proximityThresholdMeters: 0)。
 *   - 透過持久化快取 (tabelog_geocode_cache.json) + Google Maps API / GAS Maps 代理分批補齊精準座標，
 *     僅將已完成精準定位且通過都道府縣一致性檢查的門市寫入 tabelog_seed.json 上架。
 *
 * CLI 參數：
 *   --mode=award|hyakumeiten|all   (預設 all)
 *   --geocode-limit=300            (每次最多呼叫外部定位 API 的筆數，預設 300)
 *   --no-geocode                   (僅爬取並更新待定位清單，不呼叫定位 API)
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import * as cheerio from 'cheerio';
import { fetchWithRetry, formatSpotRecord } from './crawler_utils.js';
import { normalizePrefecture } from '../../src/utils/search.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpot, validateSpotsBatch, JAPAN_BOUNDS } from '../core/validator.js';
import { normalizeOpeningHoursText } from '../core/enrichment_merger.js';

const AWARD_LIST_URL = 'https://award.tabelog.com/restaurants?utf8=%E2%9C%93&genre_id=0&prefecture_id=0';
const HYAKUMEITEN_INDEX_URL = 'https://award.tabelog.com/hyakumeiten';
const SITE_ORIGIN = 'https://award.tabelog.com';

const REQUEST_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ja,zh-TW;q=0.9,en;q=0.8'
};

const SEED_PATH = path.resolve('src/data/tabelog_seed.json');
const CACHE_PATH = path.resolve('src/data/tabelog_geocode_cache.json');
const OSM_INDEX_PATH = path.resolve('src/data/tabelog_osm_index.json');
const PENDING_PATH = path.resolve('src/data/tabelog_pending.json');
const STATION_MASTER_PATH = path.resolve('src/data/station_master.json');
const STATIONS_PATH = path.resolve('src/data/stations.json');

const OVERPASS_INTERPRETER_URL = 'https://overpass-api.de/api/interpreter';
const GSI_SEARCH_URL = 'https://msearch.gsi.go.jp/address-search/AddressSearch';

const PREFECTURE_BBOXES = {
  '東京都': [35.50, 138.94, 35.89, 139.92],
  '大阪府': [34.27, 135.09, 35.05, 135.75],
  '京都府': [34.70, 134.85, 35.78, 136.06],
  '神奈川縣': [35.12, 138.91, 35.67, 139.79],
  '愛知縣': [34.57, 136.67, 35.42, 137.84],
  '福岡縣': [33.00, 130.03, 33.97, 131.19],
  '北海道': [41.35, 139.33, 45.56, 145.82],
  '兵庫縣': [34.15, 134.25, 35.68, 135.47],
  '埼玉縣': [35.75, 138.71, 36.29, 139.90],
  '千葉縣': [34.89, 139.74, 36.11, 140.88]
};

/**
 * 將 OSM Overpass 餐飲節點之 addr:* 組裝為日本完整門牌地址（含郵遞區號）
 */
export function buildOsmJapaneseAddress(tags = {}, fallbackPrefecture = '') {
  if (!tags || typeof tags !== 'object') return '';
  if (tags['addr:full'] && /\d{3}-\d{4}/.test(tags['addr:full'])) {
    return tags['addr:full'].trim();
  }
  const postcode = (tags['addr:postcode'] || '').replace(/[^\d-]/g, '').trim();
  const formattedZip = /^\d{7}$/.test(postcode)
    ? `${postcode.slice(0, 3)}-${postcode.slice(3)}`
    : /^\d{3}-\d{4}$/.test(postcode)
      ? postcode
      : '';
  if (!formattedZip) return '';

  const pref = tags['addr:province'] || fallbackPrefecture || '';
  const city = tags['addr:city'] || '';
  const suburb = tags['addr:quarter'] || tags['addr:suburb'] || tags['addr:neighbourhood'] || '';
  const block = [tags['addr:block_number'], tags['addr:housenumber']].filter(Boolean).join('-');
  const street = tags['addr:street'] || '';
  const body = `${pref}${city}${suburb}${street}${block}`.replace(/\s+/g, '');
  if (!body) return '';
  return `日本、〒${formattedZip} ${body}`.trim();
}

export async function verifyGsiCoordinates(address = '') {
  const clean = address.replace(/^日本、?\s*〒?\d{3}-?\d{4}\s*/, '').trim();
  if (!clean) return null;
  try {
    const res = await fetch(`${GSI_SEARCH_URL}?q=${encodeURIComponent(clean)}`, {
      signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) return null;
    const data = await res.json();
    const coords = data?.[0]?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      return { lng: Number(coords[0]), lat: Number(coords[1]) };
    }
  } catch {
    // ignore GSI timeout
  }
  return null;
}

export async function buildTabelogOsmIndex(prefectures = ['東京都', '大阪府', '京都府', '神奈川縣', '愛知縣', '福岡縣'], options = {}) {
  const { verbose = true } = options;
  const indexByPref = readJsonSafe(OSM_INDEX_PATH, {});

  for (const rawPref of prefectures) {
    const pref = normalizePrefecture(rawPref);
    const bbox = PREFECTURE_BBOXES[pref];
    if (!bbox) continue;
    const [s, w, n, e] = bbox;
    const ql = `[out:json][timeout:60];(node["name"]["addr:postcode"]["amenity"~"restaurant|cafe|fast_food|bar|izakaya|pub|ice_cream"](${s},${w},${n},${e});node["name"]["addr:postcode"]["shop"~"bakery|confectionery|pastry"](${s},${w},${n},${e}););out body;`;
    try {
      if (verbose) console.log(`  🗺️ 拉取 OSM Overpass 餐飲門牌索引: [${pref}]...`);
      const res = await fetch(OVERPASS_INTERPRETER_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'japan-travel-map-guide/1.0 (https://github.com/imhahac/japan-travel-map-guide)'
        },
        body: `data=${encodeURIComponent(ql)}`,
        signal: AbortSignal.timeout(65000)
      });
      if (!res.ok) {
        if (verbose) console.warn(`    ⚠️ [${pref}] Overpass HTTP ${res.status}，跳過該區索引`);
        continue;
      }
      const json = await res.json();
      const entries = [];
      for (const el of json.elements || []) {
        const tags = el.tags || {};
        const addr = buildOsmJapaneseAddress(tags, pref);
        if (!addr || !isInsideJapan(el.lat, el.lon)) continue;
        entries.push({
          name: tags.name || tags['name:ja'] || '',
          lat: el.lat,
          lng: el.lon,
          address: addr,
          phone: (tags['contact:phone'] || tags.phone || '').split(';')[0].trim(),
          openingHours: normalizeOpeningHoursText(tags.opening_hours || '')
        });
      }
      indexByPref[pref] = entries;
      if (verbose) console.log(`    ✓ [${pref}] 建立 ${entries.length} 筆含郵遞區號之餐飲門牌索引`);
    } catch (err) {
      if (verbose) console.warn(`    ⚠️ [${pref}] Overpass 索引略過: ${err.message}`);
    }
    await sleep(1500);
  }

  fs.mkdirSync(path.dirname(OSM_INDEX_PATH), { recursive: true });
  fs.writeFileSync(OSM_INDEX_PATH, JSON.stringify(indexByPref), 'utf8');
  return indexByPref;
}

function normalizeStrictOsmName(name = '') {
  return String(name || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\([^)]*\)|（[^）]*）/g, '')
    .replace(/[\u3000\s・･\-‐‑–—−_'’"“”「」『』.,、。/／]+/g, '')
    .replace(/(本店|支店|店)$/g, '')
    .trim();
}

export function matchRecordInOsmIndex(record, osmIndexByPref = {}) {
  const normPref = record?.prefecture ? normalizePrefecture(record.prefecture) : '';
  const candidates = osmIndexByPref[normPref] || osmIndexByPref[record?.prefecture];
  if (!Array.isArray(candidates) || candidates.length === 0) return null;

  const targetName = normalizeStrictOsmName(record?.nameJa);
  // 全都縣比對嚴禁使用模糊 substring 或 bigram Dice（避免 NK->anko、リストランテ 等大量跨店誤配）
  if (!targetName || targetName.length < 3) return null;

  const matches = candidates.filter((c) => {
    if (!c.name || !c.address) return false;
    if (!isPrefectureConsistent(record.prefecture, c.address)) return false;
    if (!isPreciseJapaneseAddress(c.address)) return false;
    const candName = normalizeStrictOsmName(c.name);
    if (!candName || candName !== targetName) return false;
    return true;
  });

  if (matches.length !== 1) return null;
  const hit = matches[0];
  return {
    lat: hit.lat,
    lng: hit.lng,
    address: hit.address,
    phone: hit.phone || '',
    openingHours: hit.openingHours || '',
    source: 'osm_overpass_poi'
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function extractTabelogId(url = '') {
  const m = String(url).match(/\/(\d{6,10})\/?(?:\?.*)?$/);
  return m ? m[1] : '';
}

function mapAwardRank(labelText = '', classAttr = '') {
  const txt = `${labelText} ${classAttr}`.toUpperCase();
  if (txt.includes('GOLD')) return 'Award 金賞';
  if (txt.includes('SILVER')) return 'Award 銀賞';
  if (txt.includes('BRONZE')) return 'Award 銅賞';
  return 'Award 金賞';
}

export function parseAwardListHtml(html = '') {
  const $ = cheerio.load(html);
  const items = [];

  $('li.award-rstlst__item').each((_, el) => {
    const $el = $(el);
    const link = $el.find('a.award-rstlst__target').attr('href') || '';
    const tabelogId = extractTabelogId(link);
    if (!tabelogId) return;

    const nameJa = $el.find('.award-rstlst__rst-name').text().replace(/\s+/g, ' ').trim();
    const nameEn = $el.find('.award-rstlst__en-name').text().replace(/\s+/g, ' ').trim();
    const labelEl = $el.find('.award-rstlst__award-label');
    const awardRank = mapAwardRank(labelEl.text(), labelEl.attr('class') || '');
    const areaGenre = $el.find('.award-rstlst__area-genre').text().replace(/\s+/g, ' ').trim();
    const parts = areaGenre.split('/').map((s) => s.trim()).filter(Boolean);
    const genre = parts.length > 1 ? parts.slice(0, -1).join(' / ') : '';
    const rawPref = parts.length > 0 ? parts[parts.length - 1] : '';
    const prefecture = normalizePrefecture(rawPref, areaGenre, nameJa);

    const imgEl = $el.find('.award-rstlst__rst-image img');
    const imageUrl = imgEl.attr('data-src') || imgEl.attr('src') || '';

    items.push({
      tabelogId,
      tabelogUrl: link.startsWith('http') ? link : `${SITE_ORIGIN}${link}`,
      nameJa: nameJa || nameEn,
      nameEn,
      awardRank,
      genre,
      areaText: rawPref,
      prefecture,
      imageUrl: imageUrl.includes('clear-') ? '' : imageUrl
    });
  });

  return items;
}

export function parseHyakumeitenIndexHtml(html = '') {
  const $ = cheerio.load(html);
  const categories = new Map();

  $('a[href^="/hyakumeiten/"]').each((_, el) => {
    const href = ($(el).attr('href') || '').split('?')[0].replace(/\/$/, '');
    if (!href || href === '/hyakumeiten') return;
    const slug = href.replace(/^\/hyakumeiten\//, '');
    if (!slug || slug.includes('/')) return;
    const rawTitle = $(el).text().replace(/\s+/g, ' ').trim();
    if (!categories.has(slug)) {
      categories.set(slug, {
        slug,
        url: `${SITE_ORIGIN}${href}`,
        title: rawTitle || slug
      });
    } else if (rawTitle && categories.get(slug).title === slug) {
      categories.get(slug).title = rawTitle;
    }
  });

  return Array.from(categories.values());
}

export const PRIORITY_HYAKUMEITEN_SLUGS = [
  'yakitori_east', 'yakitori_west',
  'sukiyaki_shabushabu',
  'yakiniku_tokyo', 'yakiniku_east', 'yakiniku_west',
  'izakaya_east', 'izakaya_west',
  'wagashi_tokyo', 'wagashi_east', 'wagashi_west',
  'sweets_tokyo', 'sweets_east', 'sweets_west',
  'ice_gelato',
  'unagi',
  'bread_tokyo', 'bread_east', 'bread_west',
  'kissaten',
  'curry_tokyo', 'curry_east', 'curry_west',
  'asia_ethnic_tokyo', 'asia_ethnic_east', 'asia_ethnic_west',
  'shokudo',
  'spanish',
  'chinese_tokyo', 'chinese_east', 'chinese_west',
  'hamburger',
  'tonkatsu'
];

export const HYAKUMEITEN_GROUP_SLUGS = {
  yakitori: ['yakitori_east', 'yakitori_west'],
  sukiyaki_shabushabu: ['sukiyaki_shabushabu'],
  yakiniku: ['yakiniku_tokyo', 'yakiniku_east', 'yakiniku_west'],
  izakaya: ['izakaya_east', 'izakaya_west'],
  wagashi: ['wagashi_tokyo', 'wagashi_east', 'wagashi_west'],
  sweets: ['sweets_tokyo', 'sweets_east', 'sweets_west'],
  ice_gelato: ['ice_gelato'],
  unagi: ['unagi'],
  bread: ['bread_tokyo', 'bread_east', 'bread_west'],
  kissaten: ['kissaten'],
  curry: ['curry_tokyo', 'curry_east', 'curry_west'],
  asia_ethnic: ['asia_ethnic_tokyo', 'asia_ethnic_east', 'asia_ethnic_west'],
  shokudo: ['shokudo'],
  spanish: ['spanish'],
  chinese: ['chinese_tokyo', 'chinese_east', 'chinese_west'],
  hamburger: ['hamburger'],
  tonkatsu: ['tonkatsu']
};

export function resolveTargetHyakumeitenSlugs({ preset = '', groups = [], slugs = [] } = {}) {
  const out = new Set();
  if (preset === 'selected' || preset === 'priority') {
    PRIORITY_HYAKUMEITEN_SLUGS.forEach((s) => out.add(s));
  }
  const groupList = Array.isArray(groups)
    ? groups
    : String(groups || '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const g of groupList) {
    const mapped = HYAKUMEITEN_GROUP_SLUGS[g.toLowerCase()];
    if (mapped) {
      mapped.forEach((s) => out.add(s));
    } else {
      out.add(g);
    }
  }
  const slugList = Array.isArray(slugs)
    ? slugs
    : String(slugs || '').split(',').map((s) => s.trim()).filter(Boolean);
  slugList.forEach((s) => out.add(s));
  return Array.from(out);
}

const HYAKUMEITEN_GENRE_MAP = {
  ramen: '拉麵',
  yakiniku: '燒肉・肉料理',
  sushi: '壽司',
  sweets: '甜點',
  cafe: '咖啡・喫茶',
  kissaten: '咖啡・喫茶',
  wagashi: '和菓子・甘味',
  bread: '烘焙麵包',
  curry: '咖哩',
  italian: '義式料理',
  french: '法式料理',
  chinese: '中華料理',
  japanese: '日本料理',
  izakaya: '居酒屋・酒吧',
  yakitori: '燒鳥・串燒',
  tonkatsu: '炸豬排',
  udon: '麵食・烏龍蕎麥',
  soba: '麵食・烏龍蕎麥',
  unagi: '鰻魚',
  tempura: '天婦羅',
  steak: '燒肉・肉料理',
  sukiyaki_shabushabu: '壽喜燒・涮涮鍋',
  yoshoku: '食堂・定食',
  shokudo: '食堂・定食',
  okonomiyaki: '食堂・定食',
  gyoza: '中華料理',
  hamburger: '漢堡',
  pizza: '義式料理',
  spanish: '西班牙料理',
  asia_ethnic: '亞洲料理',
  creative_innovative: '創新料理',
  ice_gelato: '冰淇淋',
  bar: '居酒屋・酒吧',
  tachinomi: '居酒屋・酒吧',
  toriryori: '燒鳥・串燒'
};

function cleanHyakumeitenGenre(title = '', slug = '') {
  const s = String(slug || '').toLowerCase();
  for (const [prefix, label] of Object.entries(HYAKUMEITEN_GENRE_MAP)) {
    if (s === prefix || s.startsWith(`${prefix}_`)) {
      return label;
    }
  }
  const cleaned = String(title || '')
    .replace(/百名店\s*\d*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned && cleaned.length <= 30) return cleaned;
  return slug.replace(/_/g, ' ');
}

export function parseHyakumeitenCategoryHtml(html = '', categoryTitle = '', slug = '') {
  const $ = cheerio.load(html);
  const items = [];
  const hyakuGenre = cleanHyakumeitenGenre(categoryTitle, slug);

  $('.hyakumeiten-shop__item').each((_, el) => {
    const $el = $(el);
    const link = $el.find('a.hyakumeiten-shop__target').attr('href') || '';
    const tabelogId = extractTabelogId(link);
    if (!tabelogId) return;

    const nameJa = $el.find('.hyakumeiten-shop__name').text().replace(/\s+/g, ' ').trim();
    const areaText = $el.find('.hyakumeiten-shop__area').text().replace(/\s+/g, ' ').trim();
    const prefecture = normalizePrefecture('', areaText, nameJa);

    const imgEl = $el.find('.hyakumeiten-shop__img img');
    const imageUrl = imgEl.attr('data-src') || imgEl.attr('src') || '';

    items.push({
      tabelogId,
      tabelogUrl: link.startsWith('http') ? link : `https://tabelog.com${link}`,
      nameJa,
      areaText,
      prefecture,
      hyakuGenre,
      imageUrl: imageUrl.includes('clear-') ? '' : imageUrl
    });
  });

  return items;
}

export function mergeAwardAndHyakumeiten(awardItems = [], hyakuItems = []) {
  const byId = new Map();

  for (const item of awardItems) {
    if (!item?.tabelogId) continue;
    const existing = byId.get(item.tabelogId);
    if (!existing) {
      byId.set(item.tabelogId, {
        tabelogId: item.tabelogId,
        tabelogUrl: item.tabelogUrl,
        nameJa: item.nameJa,
        nameEn: item.nameEn || '',
        subcategory: item.awardRank || 'Award 金賞',
        brand: item.awardRank || 'Award 金賞',
        genre: item.genre || '',
        areaText: item.areaText || '',
        prefecture: item.prefecture || '其他',
        imageUrl: item.imageUrl || '',
        tags: [item.awardRank || 'Award 金賞', item.genre].filter(Boolean),
        hyakuGenres: []
      });
    }
  }

  for (const item of hyakuItems) {
    if (!item?.tabelogId) continue;
    const existing = byId.get(item.tabelogId);
    const hyakuTag = item.hyakuGenre ? `百名店・${item.hyakuGenre}` : '百名店';
    if (existing) {
      if (!existing.hyakuGenres.includes(hyakuTag)) {
        existing.hyakuGenres.push(hyakuTag);
      }
      if (!existing.tags.includes('兼獲百名店')) {
        existing.tags.push('兼獲百名店');
      }
      if (!existing.tags.includes(hyakuTag)) {
        existing.tags.push(hyakuTag);
      }
      if ((!existing.areaText || existing.areaText.length < item.areaText.length) && item.areaText) {
        existing.areaText = item.areaText;
      }
      if (existing.prefecture === '其他' && item.prefecture && item.prefecture !== '其他') {
        existing.prefecture = item.prefecture;
      }
    } else {
      byId.set(item.tabelogId, {
        tabelogId: item.tabelogId,
        tabelogUrl: item.tabelogUrl,
        nameJa: item.nameJa,
        nameEn: '',
        subcategory: '百名店',
        brand: '百名店',
        genre: item.hyakuGenre || '',
        areaText: item.areaText || '',
        prefecture: item.prefecture || '其他',
        imageUrl: item.imageUrl || '',
        tags: ['百名店', hyakuTag].filter(Boolean),
        hyakuGenres: [hyakuTag]
      });
    }
  }

  return Array.from(byId.values());
}

export function isPrefectureConsistent(expectedPref = '', resolvedAddress = '') {
  if (!expectedPref || expectedPref === '其他' || !resolvedAddress) return true;
  const normExp = normalizePrefecture(expectedPref);
  const normAddr = normalizePrefecture('', resolvedAddress);
  if (normExp && normAddr && normAddr !== '其他' && normExp === normAddr) {
    return true;
  }
  const shortExp = normExp.replace(/(都|道|府|縣)$/, '');
  const normAddrClean = String(resolvedAddress || '')
    .replace(/沖縄/g, '沖繩')
    .replace(/静岡/g, '靜岡')
    .replace(/広島/g, '廣島')
    .replace(/徳島/g, '德島')
    .replace(/鹿児島/g, '鹿兒島')
    .replace(/県/g, '縣');
  // 避免 '東京都新宿区'.includes('京都') 假陽性：僅允許完整府縣名或非「東」字邊界比對
  if (normAddrClean.includes(normExp)) return true;
  if (normExp === '京都府') return /京都府/.test(normAddrClean);
  return shortExp.length >= 2 && new RegExp(`(?:^|[\\s、,〒0-9-])${shortExp}(?:都|道|府|縣|県)`).test(normAddrClean);
}

export function isPreciseJapaneseAddress(resolvedAddress = '') {
  if (!resolvedAddress || !/\d{3}-\d{4}/.test(resolvedAddress)) return false;
  if (/駅\s*$/.test(String(resolvedAddress).trim())) return false;
  const body = resolvedAddress.replace(/〒?\s*\d{3}-\d{4}/g, '');
  return /[0-9０-９丁目番地号−-]|上る|下る|東入|西入/.test(body);
}

function isInsideJapan(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    !Number.isNaN(lat) &&
    !Number.isNaN(lng) &&
    lat >= JAPAN_BOUNDS.minLat &&
    lat <= JAPAN_BOUNDS.maxLat &&
    lng >= JAPAN_BOUNDS.minLng &&
    lng <= JAPAN_BOUNDS.maxLng
  );
}

async function geocodeViaGoogleMapsApi(query, apiKey) {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&language=ja&region=jp&key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Google Maps Geocode HTTP ${res.status}`);
  const data = await res.json();
  if (data.status === 'OVER_QUERY_LIMIT') {
    const err = new Error('Google Maps API OVER_QUERY_LIMIT');
    err.isQuotaExceeded = true;
    throw err;
  }
  if (data.status !== 'OK' || !Array.isArray(data.results) || data.results.length === 0) {
    return null;
  }
  const top = data.results[0];
  return {
    lat: top.geometry?.location?.lat,
    lng: top.geometry?.location?.lng,
    address: top.formatted_address || '',
    source: 'google_maps_api'
  };
}

function isQuotaErrorMessage(msg = '') {
  return /(單日叫用|次數過多|too many times|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|quota)/i.test(String(msg || ''));
}

async function geocodeViaGasProxy(query, prefecture, gasUrl, secret) {
  const res = await fetch(gasUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'geocode',
      secret,
      query,
      prefecture
    }),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`GAS Geocode HTTP ${res.status}`);
  const data = await res.json();
  if (data && (isQuotaErrorMessage(data.error) || isQuotaErrorMessage(data.status))) {
    const err = new Error(data.error || data.status || 'GAS Geocode quota exceeded');
    err.isQuotaExceeded = true;
    throw err;
  }
  if (!data || typeof data !== 'object') {
    throw new Error('GAS Geocode returned empty or invalid JSON');
  }
  if (data.error) {
    const errText = String(data.error);
    const statusText = String(data.status || '');
    const isRealNotFound = /^not found$/i.test(errText) && /^ZERO_RESULTS$/i.test(statusText);
    if (isRealNotFound) {
      return null;
    }
    throw new Error(`GAS Geocode error: ${errText}${statusText ? ` (${statusText})` : ''}`);
  }
  if (typeof data.lat !== 'number' || typeof data.lng !== 'number') {
    return null;
  }
  return {
    lat: data.lat,
    lng: data.lng,
    address: data.address || '',
    source: 'gas_maps'
  };
}

export async function geocodeTabelogRecord(record, cache = {}, options = {}) {
  const cached = cache[record.tabelogId];
  if (cached && isInsideJapan(cached.lat, cached.lng) && isPreciseJapaneseAddress(cached.address)) {
    return { status: 'cached', geo: cached };
  }

  // Layer 1 (零費用前置比對)：OSM Overpass 含郵遞區號之唯一門牌 POI (+ 必要時 GSI 座標複驗)
  if (options.osmIndex) {
    const osmHit = matchRecordInOsmIndex(record, options.osmIndex);
    if (osmHit && isInsideJapan(osmHit.lat, osmHit.lng)) {
      const gsiPt = await verifyGsiCoordinates(osmHit.address);
      if (gsiPt && isInsideJapan(gsiPt.lat, gsiPt.lng)) {
        const dLat = Math.abs(gsiPt.lat - osmHit.lat);
        const dLng = Math.abs(gsiPt.lng - osmHit.lng);
        if (dLat <= 0.02 && dLng <= 0.025) {
          return { status: 'geocoded_osm', geo: osmHit };
        }
      } else {
        return { status: 'geocoded_osm', geo: osmHit };
      }
    }
  }

  const googleKey = options.googleMapsApiKey || process.env.GOOGLE_MAPS_API_KEY || '';
  const gasUrl = options.gasWebhookUrl || process.env.GAS_WEBHOOK_URL || '';
  const secret = options.webhookSecret || process.env.WEBHOOK_SECRET || '';

  if (!googleKey && !gasUrl) {
    return { status: 'skipped_no_provider', geo: null };
  }

  const cleanArea = String(record.areaText || '').replace(/\S+駅/g, '').trim();
  const areaHint = cleanArea || record.prefecture || '';
  const query = `${record.nameJa} ${areaHint} 日本`.replace(/\s+/g, ' ').trim();

  let geo = null;
  try {
    if (googleKey) {
      geo = await geocodeViaGoogleMapsApi(query, googleKey);
    } else if (gasUrl) {
      geo = await geocodeViaGasProxy(query, record.prefecture, gasUrl, secret);
    }
  } catch (err) {
    if (err.isQuotaExceeded || isQuotaErrorMessage(err.message)) {
      return { status: 'quota_exceeded', error: err.message, geo: null };
    }
    return { status: 'error', error: err.message, geo: null };
  }

  if (!geo || !isInsideJapan(geo.lat, geo.lng)) {
    return { status: 'not_found', geo: null };
  }

  if (!isPrefectureConsistent(record.prefecture, geo.address)) {
    return { status: 'prefecture_mismatch', geo: null, address: geo.address };
  }

  // 攔截 Geocoder 退回至車站中心點（例：「...丸の内２丁目２ 二重橋前駅」），避免多間名店誤疊於同站點
  if (/駅\s*$/.test(String(geo.address || '').trim())) {
    return { status: 'imprecise_address', geo: null, address: geo.address };
  }

  if (!isPreciseJapaneseAddress(geo.address)) {
    return { status: 'imprecise_address', geo: null, address: geo.address };
  }

  return { status: 'geocoded', geo };
}

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {
    // ignore corrupt file
  }
  return fallback;
}

export async function crawlAwardAllPages({ verbose = true } = {}) {
  const all = [];
  for (let page = 1; page <= 12; page++) {
    const url = page === 1 ? AWARD_LIST_URL : `${AWARD_LIST_URL}&page=${page}`;
    if (verbose) console.log(`  📄 Fetching Award Page ${page}...`);
    const res = await fetchWithRetry(url, { headers: REQUEST_HEADERS });
    if (!res || !res.ok) break;
    const html = await res.text();
    const parsed = parseAwardListHtml(html);
    if (parsed.length === 0) break;
    all.push(...parsed);
    if (parsed.length < 100) break;
    await sleep(300);
  }
  return all;
}

export async function crawlHyakumeitenAll({ targetSlugs = [], verbose = true } = {}) {
  if (verbose) console.log('  📄 Fetching Hyakumeiten index...');
  const indexRes = await fetchWithRetry(HYAKUMEITEN_INDEX_URL, { headers: REQUEST_HEADERS });
  if (!indexRes || !indexRes.ok) return [];
  const indexHtml = await indexRes.text();
  let categories = parseHyakumeitenIndexHtml(indexHtml);

  if (Array.isArray(targetSlugs) && targetSlugs.length > 0) {
    const targetSet = new Set(targetSlugs);
    const matched = categories.filter((c) => targetSet.has(c.slug));
    const matchedSet = new Set(matched.map((c) => c.slug));
    const missing = targetSlugs.filter((s) => !matchedSet.has(s));
    if (missing.length > 0 && verbose) {
      console.warn(`  ⚠️ 以下指定 slug 未出現在百名店首頁清單: ${missing.join(', ')}`);
    }
    categories = matched;
  }

  if (verbose) console.log(`  🔍 Found ${categories.length} Hyakumeiten category pages.`);

  const all = [];
  for (let i = 0; i < categories.length; i++) {
    const cat = categories[i];
    if (verbose && (i % 10 === 0 || i === categories.length - 1)) {
      console.log(`  🍜 Fetching Hyakumeiten [${i + 1}/${categories.length}] ${cat.slug}...`);
    }
    try {
      const res = await fetchWithRetry(cat.url, { headers: REQUEST_HEADERS });
      if (res && res.ok) {
        const html = await res.text();
        const parsed = parseHyakumeitenCategoryHtml(html, cat.title, cat.slug);
        all.push(...parsed);
      }
    } catch (err) {
      if (verbose) console.warn(`  ⚠️ Failed ${cat.slug}: ${err.message}`);
    }
    await sleep(350);
  }
  return all;
}

export function mergeSeedSpotsPreservingAward(existingSpots = [], incomingSpots = []) {
  const byId = new Map();
  existingSpots.forEach((s) => {
    if (s?.id) byId.set(s.id, s);
  });

  const splitTags = (t) =>
    Array.isArray(t)
      ? t
      : String(t || '').split(/[,，]/).map((x) => x.trim()).filter(Boolean);

  incomingSpots.forEach((inc) => {
    if (!inc?.id) return;
    const prev = byId.get(inc.id);
    if (prev && /^Award\s+/.test(prev.subcategory || '') && inc.subcategory === '百名店') {
      const mergedTags = [
        ...new Set([
          ...splitTags(prev.tags),
          '兼獲百名店',
          ...splitTags(inc.tags).filter((x) => x !== '百名店')
        ])
      ];
      byId.set(inc.id, {
        ...prev,
        tags: Array.isArray(prev.tags) ? mergedTags : mergedTags.join(', ')
      });
    } else {
      byId.set(inc.id, inc);
    }
  });

  return Array.from(byId.values());
}

export function filterRecordsByPrefectures(records = [], prefectures = []) {
  const list = Array.isArray(prefectures)
    ? prefectures
    : String(prefectures || '')
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean);
  if (list.length === 0) return records;
  const norm = (s) => normalizePrefecture(String(s || '').trim());
  const targetSet = new Set(list.map(norm));
  return records.filter((rec) => targetSet.has(norm(rec?.prefecture)));
}

export async function runTabelogCrawl({
  mode = 'all',
  preset = '',
  groups = [],
  slugs = [],
  prefectures = [],
  fromPending = false,
  geocodeLimit = 300,
  noGeocode = false,
  retryFailed = false,
  fetchOsmIndex = false,
  verbose = true
} = {}) {
  const targetSlugs = resolveTargetHyakumeitenSlugs({ preset, groups, slugs });
  const prefList = Array.isArray(prefectures)
    ? prefectures
    : String(prefectures || '')
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean);
  const effectiveMode = fromPending ? 'pending' : (targetSlugs.length > 0 && mode === 'all' ? 'hyakumeiten' : mode);
  const isPartialRun = fromPending || effectiveMode !== 'all' || targetSlugs.length > 0 || prefList.length > 0;

  if (verbose) {
    console.log(
      `🏆 [Tabelog 名店] 開始抓取 (mode=${effectiveMode}, fromPending=${fromPending}, prefectures=${prefList.length || 'ALL'}, targetSlugs=${targetSlugs.length || 'ALL'}, geocodeLimit=${geocodeLimit}, noGeocode=${noGeocode}, retryFailed=${retryFailed})...`
    );
  }

  let awardItems = [];
  let hyakuItems = [];
  let merged = [];
  if (fromPending) {
    const rawPending = readJsonSafe(PENDING_PATH, []);
    merged = filterRecordsByPrefectures(rawPending, prefList);
    if (verbose) {
      console.log(`📂 由 tabelog_pending.json 載入 ${rawPending.length} 筆 ➔ 依都道府縣篩選後共 ${merged.length} 筆`);
    }
  } else {
    awardItems = effectiveMode === 'hyakumeiten' ? [] : await crawlAwardAllPages({ verbose });
    hyakuItems = effectiveMode === 'award' ? [] : await crawlHyakumeitenAll({ targetSlugs, verbose });
    merged = filterRecordsByPrefectures(mergeAwardAndHyakumeiten(awardItems, hyakuItems), prefList);
    if (verbose) {
      console.log(`📊 原始解析：Award ${awardItems.length} 筆、百名店 ${hyakuItems.length} 筆 ➔ 合併篩選後共 ${merged.length} 間不重複名店`);
    }
  }

  let osmIndex = readJsonSafe(OSM_INDEX_PATH, null);
  if (fetchOsmIndex && !noGeocode) {
    const targetOsmPrefs = prefList.length > 0 ? prefList.map((p) => normalizePrefecture(p)) : undefined;
    osmIndex = await buildTabelogOsmIndex(targetOsmPrefs, { verbose });
  }

  const cache = readJsonSafe(CACHE_PATH, {});
  const rawStations = readJsonSafe(STATION_MASTER_PATH, null) || readJsonSafe(STATIONS_PATH, []);
  const stationsList = Array.isArray(rawStations) ? rawStations : Object.values(rawStations || {});
  const seedSpots = [];
  const pending = [];
  let apiCalls = 0;
  let stopGeocoding = false;
  let osmMatched = 0;
  let mismatchSkipped = 0;
  let failedSkipped = 0;
  let consecutiveErrors = 0;

  for (const rec of merged) {
    const cached = cache[rec.tabelogId];
    const isFailedCached = Boolean(cached && cached.failed);
    let geo =
      cached && !isFailedCached && isInsideJapan(cached.lat, cached.lng) && isPreciseJapaneseAddress(cached.address)
        ? cached
        : null;
    if (cached && !isFailedCached && !geo) {
      delete cache[rec.tabelogId];
    }

    if (!geo && osmIndex) {
      const osmHit = matchRecordInOsmIndex(rec, osmIndex);
      if (osmHit && isInsideJapan(osmHit.lat, osmHit.lng)) {
        const gsiPt = await verifyGsiCoordinates(osmHit.address);
        const gsiOk =
          Boolean(gsiPt) &&
          isInsideJapan(gsiPt.lat, gsiPt.lng) &&
          Math.abs(gsiPt.lat - osmHit.lat) <= 0.02 &&
          Math.abs(gsiPt.lng - osmHit.lng) <= 0.025;
        if (gsiOk) {
          geo = osmHit;
          cache[rec.tabelogId] = geo;
          osmMatched += 1;
        }
      }
    }

    if (!geo && isFailedCached && !retryFailed) {
      failedSkipped += 1;
      pending.push(rec);
      continue;
    }

    if (!geo && !noGeocode && !stopGeocoding && apiCalls < geocodeLimit) {
      apiCalls += 1;
      const result = await geocodeTabelogRecord(rec, cache);
      if (result.status === 'geocoded' && result.geo) {
        geo = result.geo;
        cache[rec.tabelogId] = geo;
        consecutiveErrors = 0;
      } else if (result.status === 'quota_exceeded') {
        if (verbose) {
          console.warn(`  ⚠️ 定位服務已達單日配額上限 (${result.error})，立即停止本次查詢（待配額重置後接續）。`);
        }
        stopGeocoding = true;
      } else if (result.status === 'error') {
        consecutiveErrors += 1;
        if (verbose) {
          console.warn(`  ⚠️ 定位服務發生錯誤 (${consecutiveErrors}/3): ${result.error}`);
        }
        if (consecutiveErrors >= 3) {
          if (verbose) {
            console.warn('  🛑 連續 3 次定位服務錯誤（可能舊版 GAS 遮蔽了配額錯誤或暫時異常），停止後續查詢且不寫入失敗快取。');
          }
          stopGeocoding = true;
        }
      } else if (result.status === 'prefecture_mismatch' || result.status === 'imprecise_address' || result.status === 'not_found') {
        consecutiveErrors = 0;
        if (result.status === 'prefecture_mismatch') mismatchSkipped += 1;
        cache[rec.tabelogId] = {
          failed: true,
          reason: result.status,
          updatedAt: new Date().toISOString()
        };
      } else if (result.status === 'skipped_no_provider') {
        stopGeocoding = true; // stop trying external paid/GAS API without provider
      }
      if (!stopGeocoding && apiCalls % 25 === 0) {
        fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
        const tmpCache = `${CACHE_PATH}.tmp`;
        fs.writeFileSync(tmpCache, JSON.stringify(cache, null, 2), 'utf8');
        fs.renameSync(tmpCache, CACHE_PATH);
      }
      if (!stopGeocoding) await sleep(120);
    }

    if (geo && isInsideJapan(geo.lat, geo.lng)) {
      const displayName = rec.nameEn && rec.nameEn !== rec.nameJa ? `${rec.nameJa} (${rec.nameEn})` : rec.nameJa;
      seedSpots.push(
        formatSpotRecord(
          {
            id: `tabelog-${rec.tabelogId}`,
            name: displayName,
            nameJa: rec.nameJa,
            category: 'Tabelog名店',
            subcategory: rec.subcategory,
            brand: rec.brand,
            prefecture: rec.prefecture,
            address: geo.address || `${rec.prefecture} ${rec.areaText}`.trim(),
            lat: geo.lat,
            lng: geo.lng,
            phone: geo.phone || '',
            openingHours: geo.openingHours || '',
            bookingUrl: rec.tabelogUrl,
            officialUrl: rec.tabelogUrl,
            imageUrl: rec.imageUrl,
            tags: rec.tags,
            notes: `${rec.brand}${rec.genre ? `（${rec.genre}）` : ''}，${rec.areaText || rec.prefecture}。`,
            source: 'tabelog_award'
          },
          stationsList
        )
      );
    } else {
      pending.push(rec);
    }
  }

  // 若全量模式意外抓取過少（部分網頁失敗或少於既有資料 85%），強制合併既有種子以防止覆蓋清空資料庫
  const existingSeedRaw = readJsonSafe(SEED_PATH, []);
  const preserveExisting = isPartialRun || merged.length < 500 || (existingSeedRaw.length > 0 && merged.length < existingSeedRaw.length * 0.85);
  const existingSeedSpots = preserveExisting ? existingSeedRaw : [];
  const mergedSeedInput = mergeSeedSpotsPreservingAward(existingSeedSpots, seedSpots);

  // 同棟大樓內常有多家百名店，僅依 tabelogId 去重 (0m)
  const { uniqueSpots } = deduplicateSpots(mergedSeedInput, 0);
  const validation = validateSpotsBatch(uniqueSpots);
  const validSpots = uniqueSpots.filter((s) => validateSpot(s).isValid);

  const succeededTabelogIds = new Set(validSpots.map((s) => String(s.id).replace(/^tabelog-/, '')));
  let finalPending = pending;
  if (preserveExisting) {
    const existingPending = readJsonSafe(PENDING_PATH, []);
    const pendingMap = new Map();
    existingPending.forEach((p) => {
      if (p?.tabelogId && !succeededTabelogIds.has(p.tabelogId)) {
        pendingMap.set(p.tabelogId, p);
      }
    });
    pending.forEach((p) => {
      if (p?.tabelogId && !succeededTabelogIds.has(p.tabelogId)) {
        pendingMap.set(p.tabelogId, p);
      }
    });
    finalPending = Array.from(pendingMap.values());
  }

  const writeJsonAtomic = (filePath, data) => {
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  };
  fs.mkdirSync(path.dirname(SEED_PATH), { recursive: true });
  writeJsonAtomic(CACHE_PATH, cache);
  writeJsonAtomic(PENDING_PATH, finalPending);
  writeJsonAtomic(SEED_PATH, validSpots);

  if (verbose) {
    console.log(
      `✅ [Tabelog 名店] 完成：上架精準定位 ${validation.validCount} 間（本次 OSM+GSI 免配額命中 ${osmMatched} 間）、待補齊定位 ${finalPending.length} 間、本次 API 查詢 ${apiCalls} 次、行政區不符攔截 ${mismatchSkipped} 筆、略過已失敗紀錄 ${failedSkipped} 筆`
    );
  }

  return {
    totalMerged: merged.length,
    publishedCount: validation.validCount,
    pendingCount: finalPending.length,
    osmMatched,
    apiCalls,
    mismatchSkipped,
    failedSkipped
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const modeArg = args.find((a) => a.startsWith('--mode='));
  const presetArg = args.find((a) => a.startsWith('--preset='));
  const groupsArg = args.find((a) => a.startsWith('--groups='));
  const slugsArg = args.find((a) => a.startsWith('--slugs='));
  const prefecturesArg = args.find((a) => a.startsWith('--prefectures='));
  const fromPending = args.includes('--from-pending');
  const limitArg = args.find((a) => a.startsWith('--geocode-limit='));
  const noGeocode = args.includes('--no-geocode');
  const retryFailed = args.includes('--retry-failed');
  const fetchOsmIndex = args.includes('--fetch-osm-index');
  const mode = modeArg ? modeArg.split('=')[1] : 'all';
  const preset = presetArg ? presetArg.split('=')[1] : '';
  const groups = groupsArg ? groupsArg.split('=')[1] : '';
  const slugs = slugsArg ? slugsArg.split('=')[1] : '';
  const prefectures = prefecturesArg ? prefecturesArg.split('=')[1] : '';
  const parsedLimit = limitArg ? parseInt(limitArg.split('=')[1], 10) : 300;
  const geocodeLimit = Number.isFinite(parsedLimit) && parsedLimit >= 0 ? parsedLimit : 300;

  runTabelogCrawl({ mode, preset, groups, slugs, prefectures, fromPending, geocodeLimit, noGeocode, retryFailed, fetchOsmIndex, verbose: true }).catch((err) => {
    console.error('❌ [Tabelog 名店] 爬取失敗:', err);
    process.exit(1);
  });
}
