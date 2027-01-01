/**
 * =========================================================================
 * 米其林指南日本餐廳 (MICHELIN Guide Japan) 官方全量爬蟲
 * =========================================================================
 * 清單來源: https://guide.michelin.com/tw/zh_TW/selection/japan/restaurants (24 頁, ~1,140 間)
 * 詳情來源: 替換路徑為 /jp/ja/ 取得 JSON-LD 日文漢字地址、日文店名、電話與官方圖片
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import * as cheerio from 'cheerio';
import { fetchWithRetry, formatSpotRecord } from './crawler_utils.js';
import { normalizePrefecture } from '../../src/utils/search.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

const LIST_BASE_URL = 'https://guide.michelin.com/tw/zh_TW/selection/japan/restaurants';
const SITE_ORIGIN = 'https://guide.michelin.com';
const REQUEST_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ja,zh-TW;q=0.9,en;q=0.8'
};

export const MICHELIN_BENCHMARK_STORES = [
  {
    id: 'michelin-1192967',
    name: '山荘 京大和 (Sanso Kyoyamato)',
    nameJa: '山荘 京大和',
    subcategory: '米其林二星',
    brand: '米其林二星',
    prefecture: '京都府',
    address: '〒605-0826 京都府京都市東山区桝屋町 359',
    lat: 34.999252,
    lng: 135.78139,
    phone: '+81 75-525-1555',
    bookingUrl: 'https://guide.michelin.com/tw/zh_TW/kyoto-region/kyoto/restaurant/sanso-kyoyamato',
    tags: ['米其林二星', '日本菜', '可線上訂位']
  },
  {
    id: 'michelin-1193242',
    name: 'Pierre',
    nameJa: 'ピエール',
    subcategory: '米其林一星',
    brand: '米其林一星',
    prefecture: '大阪府',
    address: '〒530-0011 大阪府大阪市北区大深町 3-60',
    lat: 34.70645,
    lng: 135.494552,
    phone: '+81 6-6374-5700',
    bookingUrl: 'https://guide.michelin.com/tw/zh_TW/osaka-region/osaka/restaurant/pierre-1193242',
    tags: ['米其林一星', '法國菜', '可線上訂位']
  }
];

function mapDistinction(distinction = '', pin = '') {
  const d = distinction.toLowerCase();
  const p = pin.toUpperCase();
  if (d.includes('3 star') || p === 'THREE_STARS') return '米其林三星';
  if (d.includes('2 star') || p === 'TWO_STARS') return '米其林二星';
  if (d.includes('1 star') || p === 'ONE_STAR') return '米其林一星';
  if (d.includes('bib') || p.includes('BIB')) return '必比登推介';
  return '米其林入選';
}

function mapPriceLabel(priceCode = '') {
  const map = {
    CAT_P01: '¥',
    CAT_P02: '¥¥',
    CAT_P03: '¥¥¥',
    CAT_P04: '¥¥¥¥'
  };
  return map[priceCode] || '';
}

function extractRestaurantJsonLd(html) {
  const matches = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  for (const m of matches) {
    try {
      const obj = JSON.parse(m[1]);
      if (obj && (obj['@type'] === 'Restaurant' || obj.address)) {
        return obj;
      }
    } catch {
      // Ignore invalid JSON-LD block
    }
  }
  return null;
}

async function fetchPhotonReverseAddress(lat, lng) {
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`, {
      headers: { 'User-Agent': 'JapanTravelMapGuide/0.5.0' },
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return null;
    const json = await res.json();
    const p = json?.features?.[0]?.properties;
    if (!p) return null;
    const postal = p.postcode ? `〒${p.postcode} ` : '';
    const parts = [p.state, p.city, p.district, p.locality, p.street].filter(Boolean);
    const addr = `${postal}${parts.join('')}`.trim();
    return addr || null;
  } catch {
    return null;
  }
}

async function fetchDetailInfo(twHref, allowMichelinDetail = true) {
  if (!twHref || !allowMichelinDetail) return { ld: null, rateLimited: false };
  const jaUrl = `${SITE_ORIGIN}${twHref.replace(/^\/tw\/zh_TW\//, '/jp/ja/')}`;
  try {
    const res = await fetchWithRetry(jaUrl, { headers: REQUEST_HEADERS }, 1, 8000);
    if (res.status === 403 || res.status === 429) return { ld: null, rateLimited: true };
    if (res.ok) {
      const html = await res.text();
      const ld = extractRestaurantJsonLd(html);
      if (ld) return { ld, rateLimited: false };
    }
  } catch {
    // Ignore and fallback
  }
  return { ld: null, rateLimited: false };
}

function parseListPage(html) {
  const $ = cheerio.load(html);
  const cards = [];

  $('.js-restaurant__list_item').each((_, el) => {
    const $el = $(el);
    const id = ($el.attr('data-id') || '').trim();
    const lat = parseFloat($el.attr('data-lat'));
    const lng = parseFloat($el.attr('data-lng'));
    if (!id || isNaN(lat) || isNaN(lng)) return;
    if (lat < 24 || lat > 46 || lng < 122 || lng > 146) return;

    const $love = $el.find('.love-icon');
    const distinction = $love.attr('data-dtm-distinction') || '';
    const pin = $el.attr('data-map-pin-name') || '';
    const tier = mapDistinction(distinction, pin);

    const title = $el.find('.card__menu-content--title a').first().text().replace(/\s+/g, ' ').trim();
    const detailHref = $el.find('a[href*="/restaurant/"]').first().attr('href') || '';
    const footer = $el.find('.card__menu-footer--score').text().replace(/\s+/g, ' ').trim();
    const cuisineMatch = footer.split('·')[1]?.trim() || '';

    cards.push({
      id,
      lat,
      lng,
      tier,
      title,
      detailHref,
      cuisine: cuisineMatch,
      regionAttr: $love.attr('data-dtm-region') || '',
      cityAttr: $love.attr('data-dtm-city') || '',
      districtAttr: $love.attr('data-dtm-district') || '',
      priceLabel: mapPriceLabel($love.attr('data-dtm-price') || ''),
      onlineBooking: $love.attr('data-dtm-online-booking') === 'True'
    });
  });

  const pageNums = [...html.matchAll(/\/selection\/japan\/restaurants\/page\/(\d+)/g)].map(m => parseInt(m[1], 10));
  const maxPage = pageNums.length > 0 ? Math.max(...pageNums) : 1;

  return { cards, maxPage };
}

export async function crawlMichelin(stationsList = [], options = {}) {
  const { forceBenchmark = Boolean(process.env.VITEST), verbose = true, detailConcurrency = 6 } = options;
  if (verbose) console.log('🚀 [米其林餐廳] 開始抓取日本米其林指南官方資料...');

  const rawRecords = [];

  if (forceBenchmark) {
    for (const item of MICHELIN_BENCHMARK_STORES) {
      const spot = formatSpotRecord({
        ...item,
        category: '米其林餐廳'
      }, stationsList);
      if (spot) rawRecords.push(spot);
    }
  } else {
    const firstRes = await fetchWithRetry(LIST_BASE_URL, { headers: REQUEST_HEADERS }, 3, 12000);
    if (!firstRes.ok) throw new Error(`Michelin page 1 HTTP ${firstRes.status}`);
    const firstHtml = await firstRes.text();
    const { cards: page1Cards, maxPage } = parseListPage(firstHtml);

    const cardMap = new Map();
    for (const c of page1Cards) cardMap.set(c.id, c);
    if (verbose) console.log(`  ✓ 第 1 / ${maxPage} 頁完成 (累積 ${cardMap.size} 間)`);

    for (let page = 2; page <= maxPage; page++) {
      const pageUrl = `${LIST_BASE_URL}/page/${page}`;
      const res = await fetchWithRetry(pageUrl, { headers: REQUEST_HEADERS }, 3, 12000);
      if (!res.ok) {
        console.warn(`  ⚠️ 第 ${page} 頁抓取失敗 (HTTP ${res.status})`);
        continue;
      }
      const html = await res.text();
      const { cards } = parseListPage(html);
      for (const c of cards) {
        if (!cardMap.has(c.id)) cardMap.set(c.id, c);
      }
      if (verbose && (page % 5 === 0 || page === maxPage)) {
        console.log(`  ✓ 第 ${page} / ${maxPage} 頁完成 (累積 ${cardMap.size} 間)`);
      }
      await new Promise(r => setTimeout(r, 150));
    }

    const allCards = Array.from(cardMap.values());
    const existingSeedPath = path.resolve('src/data/michelin_seed.json');
    const existingMap = new Map();
    if (fs.existsSync(existingSeedPath)) {
      try {
        const prev = JSON.parse(fs.readFileSync(existingSeedPath, 'utf8'));
        for (const s of prev) {
          if (s.id && s.address && /[一-龥]/.test(s.address)) {
            existingMap.set(s.id, s);
          }
        }
      } catch {
        // Ignore
      }
    }

    if (verbose) console.log(`📡 開始補齊 ${allCards.length} 間餐廳詳情 (已快取日文詳情: ${existingMap.size} 間)...`);

    let detailOk = 0;
    let photonOk = 0;
    let michelinBlocked = false;

    for (let i = 0; i < allCards.length; i += detailConcurrency) {
      const batch = allCards.slice(i, i + detailConcurrency);
      const settled = await Promise.all(batch.map(async (card) => {
        const cached = existingMap.get(`michelin-${card.id}`);
        if (cached) {
          detailOk++;
          return formatSpotRecord({ ...cached, lat: card.lat, lng: card.lng }, stationsList);
        }

        let ld = null;
        if (!michelinBlocked) {
          const res = await fetchDetailInfo(card.detailHref, true);
          if (res.rateLimited) {
            michelinBlocked = true;
            if (verbose) console.warn('⚠️ 米其林詳情頁觸發 403 限流，立即切換為 OSM Photon Reverse 取得日文地址...');
          } else {
            ld = res.ld;
          }
        }

        if (ld) detailOk++;

        const ldName = (ld?.name || '').trim();
        const jaPart = ldName.includes('／') ? ldName.split('／')[0].trim() : '';
        const enPart = ldName.includes('／') ? ldName.split('／')[1].trim() : card.title;
        const displayName = jaPart && enPart && jaPart !== enPart ? `${jaPart} (${enPart})` : (jaPart || card.title);
        const nameJa = jaPart || card.title;

        const addrObj = ld?.address || {};
        const street = (addrObj.streetAddress || '').trim();
        const locality = (addrObj.addressLocality || card.cityAttr || '').trim();
        const region = (addrObj.addressRegion || card.regionAttr || '').trim();
        const postal = (addrObj.postalCode || '').trim();
        let rawAddress = street
          ? `${postal ? `〒${postal} ` : ''}${street}`.trim()
          : '';

        if (!rawAddress) {
          const photonAddr = await fetchPhotonReverseAddress(card.lat, card.lng);
          if (photonAddr) {
            rawAddress = photonAddr;
            photonOk++;
          } else {
            rawAddress = `${card.regionAttr} ${card.cityAttr} ${card.districtAttr}`.replace(/\s+/g, ' ').trim();
          }
        }

        const realPref = normalizePrefecture(region, rawAddress, `${displayName} ${locality}`, card.lat, card.lng);
        const cuisine = (ld?.servesCuisine || card.cuisine || '').trim();
        const phone = (ld?.telephone || '').trim();
        let openingHours = '';
        if (typeof ld?.openingHours === 'string') {
          openingHours = ld.openingHours.trim();
        } else if (Array.isArray(ld?.openingHours)) {
          openingHours = ld.openingHours.filter(Boolean).join(', ');
        } else if (Array.isArray(ld?.openingHoursSpecification) && ld.openingHoursSpecification.length > 0) {
          const spec = ld.openingHoursSpecification[0];
          if (spec?.opens && spec?.closes) {
            openingHours = `${spec.opens}～${spec.closes}`;
          }
        }
        const imageUrl = typeof ld?.image === 'string'
          ? ld.image
          : (Array.isArray(ld?.image) ? ld.image[0] : '');

        const tags = [card.tier];
        if (cuisine) tags.push(cuisine);
        if (card.priceLabel) tags.push(card.priceLabel);
        if (card.onlineBooking) tags.push('可線上訂位');

        return formatSpotRecord({
          id: `michelin-${card.id}`,
          category: '米其林餐廳',
          subcategory: card.tier,
          brand: card.tier,
          name: displayName,
          nameJa,
          prefecture: realPref,
          address: rawAddress,
          lat: card.lat,
          lng: card.lng,
          phone,
          openingHours,
          bookingUrl: card.detailHref ? `${SITE_ORIGIN}${card.detailHref}` : LIST_BASE_URL,
          imageUrl: imageUrl || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=80',
          tags,
          notes: `${card.tier}${cuisine ? ` · ${cuisine}` : ''}${card.priceLabel ? ` · ${card.priceLabel}` : ''}，地址：${rawAddress}。`
        }, stationsList);
      }));

      for (const spot of settled) {
        if (spot) rawRecords.push(spot);
      }

      if (verbose && ((i + detailConcurrency) % 180 < detailConcurrency || i + detailConcurrency >= allCards.length)) {
        console.log(`  ✓ 進度: ${Math.min(i + detailConcurrency, allCards.length)} / ${allCards.length} (官網詳情/快取: ${detailOk}, Photon日文地址: ${photonOk})`);
      }
      await new Promise(r => setTimeout(r, 120));
    }
  }

  // proximityThresholdMeters = 0：同一棟大樓內可能同時有多家不同星級米其林餐廳，僅依官方 ID 去重
  const { uniqueSpots, duplicateCount } = deduplicateSpots(rawRecords, 0);
  const validation = validateSpotsBatch(uniqueSpots);
  if (verbose) {
    console.log(`🎉 [米其林餐廳] 建置完成: 總計 ${uniqueSpots.length} 間，重複: ${duplicateCount} 筆，驗證通過: ${validation.validCount} 間`);
  }
  return uniqueSpots;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stationsPath = path.resolve('src/data/stations.json');
  const stationsList = fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : [];
  crawlMichelin(stationsList).then(spots => {
    const outPath = path.resolve('src/data/michelin_seed.json');
    fs.writeFileSync(outPath, JSON.stringify(spots, null, 2), 'utf8');
    console.log(`💾 檔案已儲存至: ${outPath} (${spots.length} 間)`);
  }).catch(err => {
    console.error('❌ [米其林餐廳] 爬取失敗:', err);
    process.exit(1);
  });
}
