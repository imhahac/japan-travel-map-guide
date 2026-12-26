/**
 * 跨環境共用純核心引擎（零 DOM、零 localStorage、零靜態 .json import）
 * 可同時於 Vite 前端、Cloudflare Worker (wrangler/esbuild) 與 Node.js 原生 ESM stdio MCP Server 共用。
 */

import { calculateDistance } from '../geo.js';
import { normalizeSearchText, matchesSpotQuery, normalizePrefecture } from '../search.js';
import { parseSmartTravelQuery } from '../smartQueryParser.js';
import { extractSpotFeatures, evaluateJapanOpenStatus } from '../features.js';
import { findDetourSupplies } from '../detourSupply.js';
import { evaluateItineraryHealth } from '../itineraryHealth.js';
import {
  buildNavigationQuery,
  buildWalkingNavUrl,
  buildGoogleMapSearchUrl,
  buildGoogleStreetViewUrl,
  buildTabelogSpotSearchUrl
} from '../navigation.js';
import {
  TAX_FREE_PLATFORMS,
  TAX_FREE_BRAND_RULES,
  matchTaxFreeBrandRule
} from '../../constants/taxFreeGuide.js';
export const LIVING_CIRCLE_WEIGHTS = {
  cvs: 18,
  drugstore: 18,
  airport: 18,
  lateNight: 14,
  taxFree: 14,
  rainy: 10,
  breakfast: 8
};

export const LIVING_CIRCLE_DIMENSIONS = [
  { key: 'cvs', label: '超商機能', shortLabel: '超商', icon: '🏪', weight: LIVING_CIRCLE_WEIGHTS.cvs },
  { key: 'drugstore', label: '藥妝採買', shortLabel: '藥妝', icon: '💊', weight: LIVING_CIRCLE_WEIGHTS.drugstore },
  { key: 'airport', label: '機場直達', shortLabel: '機場', icon: '✈️', weight: LIVING_CIRCLE_WEIGHTS.airport },
  { key: 'lateNight', label: '深夜宵夜', shortLabel: '宵夜', icon: '🌙', weight: LIVING_CIRCLE_WEIGHTS.lateNight },
  { key: 'taxFree', label: '免稅購物', shortLabel: '免稅', icon: '🛍️', weight: LIVING_CIRCLE_WEIGHTS.taxFree },
  { key: 'rainy', label: '雨天直結', shortLabel: '雨天', icon: '☔', weight: LIVING_CIRCLE_WEIGHTS.rainy },
  { key: 'breakfast', label: '早餐咖啡', shortLabel: '早餐', icon: '☕', weight: LIVING_CIRCLE_WEIGHTS.breakfast }
];

export const JAPAN_BOUNDS_STRICT = { minLat: 24, maxLat: 46, minLng: 122, maxLng: 146.5 };

export function isValidJapanCoord(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= JAPAN_BOUNDS_STRICT.minLat &&
    lat <= JAPAN_BOUNDS_STRICT.maxLat &&
    lng >= JAPAN_BOUNDS_STRICT.minLng &&
    lng <= JAPAN_BOUNDS_STRICT.maxLng
  );
}

const CORE_AIRPORT_EXPRESS_STATIONS = [
  '東京站', '品川站', '新宿站', '澀谷站', '上野站', '日暮里站', '池袋站', '橫濱站',
  '難波站', '大阪站', '梅田站', '新大阪站', '天王寺站', '京都站',
  '名古屋站', '札幌站', '博多站', '縣廳前站'
];

export function buildAirportHubSet(airports = []) {
  return new Set([
    ...CORE_AIRPORT_EXPRESS_STATIONS,
    ...(Array.isArray(airports)
      ? airports.filter((a) => Boolean(a?.hasRail)).flatMap((a) => a.cityHubStations || [])
      : [])
  ]);
}

export function buildCompactSpotSummary(spot, refPoint = null, nowDate = new Date()) {
  const distMeters = refPoint && isValidJapanCoord(refPoint.lat, refPoint.lng) && isValidJapanCoord(spot.lat, spot.lng)
    ? Math.round(calculateDistance(refPoint.lat, refPoint.lng, spot.lat, spot.lng))
    : null;
  const openStatus = evaluateJapanOpenStatus(spot.openingHours || '', nowDate);
  const taxRule = spot.category === '購物藥妝' ? matchTaxFreeBrandRule(spot) : null;
  return {
    id: spot.id,
    name: spot.name,
    nameJa: spot.nameJa || spot.name,
    category: spot.category,
    subcategory: spot.subcategory || '',
    brand: spot.brand || '',
    cuisine: spot.cuisine || '',
    prefecture: spot.prefecture || '',
    nearestStation: spot.nearestStation || '',
    walkMinutes: Number.isFinite(spot.walkMinutes) ? spot.walkMinutes : null,
    address: spot.address || '',
    lat: spot.lat,
    lng: spot.lng,
    openingHours: spot.openingHours || '',
    openStatus: openStatus.status,
    openStatusLabel: openStatus.label || '',
    phone: spot.phone || '',
    distanceMeters: distMeters,
    taxFreeZeroFee: Boolean(taxRule?.zeroFeeEligible),
    googleNavUrl: buildWalkingNavUrl(spot, null, true),
    googleMapUrl: buildGoogleMapSearchUrl(spot)
  };
}

export function getSpotDetailCore(spot, nowDate = new Date()) {
  if (!spot) return null;
  const openStatus = evaluateJapanOpenStatus(spot.openingHours || '', nowDate);
  const features = extractSpotFeatures(spot);
  const taxRule = spot.category === '購物藥妝' ? matchTaxFreeBrandRule(spot) : null;
  const taxPlatform = taxRule ? TAX_FREE_PLATFORMS[taxRule.platformId] : null;
  return {
    ...buildCompactSpotSummary(spot, null, nowDate),
    tags: Array.isArray(spot.tags) ? spot.tags : (spot.tags ? String(spot.tags).split(/[,，]/).map((t) => t.trim()).filter(Boolean) : []),
    features,
    notes: spot.notes || '',
    bookingUrl: spot.bookingUrl || '',
    streetViewUrl: buildGoogleStreetViewUrl(spot),
    tabelogSearchUrl: buildTabelogSpotSearchUrl(spot),
    navigationQuery: buildNavigationQuery(spot),
    openStatusDetail: openStatus,
    taxFree: taxRule ? {
      platform: taxPlatform?.name || '',
      zeroFeeEligible: Boolean(taxRule.zeroFeeEligible),
      feeType: taxRule.feeType,
      feeValue: taxRule.feeValue,
      feeNote: taxRule.feeNote || '',
      couponSummary: taxRule.couponSummary || ''
    } : null
  };
}

export function parseQueryCore(q, stations = []) {
  return parseSmartTravelQuery(String(q || '').slice(0, 120), { stations });
}

export function searchSpotsCore(spots = [], params = {}, { stations = [], nowDate = new Date() } = {}) {
  const qRaw = String(params.q || '').trim().slice(0, 120);
  const parsed = qRaw ? parseSmartTravelQuery(qRaw, { stations }) : null;

  const category = params.category || (parsed?.isSmart ? parsed.category : null) || '';
  const brand = params.brand || (parsed?.isSmart ? parsed.brand : null) || '';
  const cuisine = params.cuisine || (parsed?.isSmart ? parsed.cuisine : null) || '';
  const rawPref = params.prefecture || (parsed?.isSmart ? parsed.prefecture : null) || '';
  const prefecture = rawPref ? normalizePrefecture(rawPref) : '';
  const stationName = params.station || (parsed?.isSmart ? parsed.station?.name : null) || '';
  const walkMax = params.walk_max !== undefined && params.walk_max !== ''
    ? Number(params.walk_max)
    : (parsed?.isSmart ? parsed.walkMaxMinutes : null);
  const openNow = params.open_now === true || params.open_now === 'true' || params.open_now === '1' || Boolean(parsed?.isSmart && parsed.openNow);
  const featureList = Array.isArray(params.features)
    ? params.features
    : params.features
      ? String(params.features).split(',').map((s) => s.trim()).filter(Boolean)
      : (parsed?.isSmart ? (parsed.features || []) : []);
  const textQuery = parsed?.isSmart ? parsed.remainingQuery : qRaw;

  const lat = params.lat !== undefined && params.lat !== '' ? Number(params.lat) : null;
  const lng = params.lng !== undefined && params.lng !== '' ? Number(params.lng) : null;
  const rawRadius = params.radius_m !== undefined && params.radius_m !== '' ? Number(params.radius_m) : NaN;
  const radiusM = Number.isFinite(rawRadius) && rawRadius > 0 ? Math.min(20000, Math.max(50, rawRadius)) : null;
  const refPoint = isValidJapanCoord(lat, lng) ? { lat, lng } : (parsed?.station ? { lat: parsed.station.lat, lng: parsed.station.lng } : null);

  const maxLimit = Math.min(50, Math.max(1, Number(params.limit) || 20));
  const offset = Math.max(0, Number(params.offset) || 0);

  const matches = [];
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    if (!s || !isValidJapanCoord(s.lat, s.lng)) continue;
    if (category && s.category !== category) continue;
    if (brand && s.brand !== brand) continue;
    if (cuisine && s.cuisine !== cuisine) continue;
    if (prefecture && s.prefecture !== prefecture) continue;
    if (stationName && s.nearestStation !== stationName && !String(s.nearestStation || '').includes(stationName.replace(/站$/, ''))) continue;
    if (Number.isFinite(walkMax) && walkMax > 0) {
      if (!Number.isFinite(s.walkMinutes) || s.walkMinutes > walkMax) continue;
    }
    if (featureList.length > 0) {
      const feats = extractSpotFeatures(s);
      if (!featureList.every((f) => feats.includes(f))) continue;
    }
    if (textQuery && !matchesSpotQuery(s, textQuery)) continue;

    let distMeters = null;
    if (refPoint) {
      distMeters = calculateDistance(refPoint.lat, refPoint.lng, s.lat, s.lng);
      if (radiusM && distMeters > radiusM) continue;
    }
    if (openNow) {
      const st = evaluateJapanOpenStatus(s.openingHours || '', nowDate);
      if (st.status !== 'open' && st.status !== 'open_24h' && st.status !== 'closing_soon') continue;
    }
    matches.push({ spot: s, distMeters });
  }

  if (refPoint) {
    matches.sort((a, b) => (a.distMeters ?? 1e9) - (b.distMeters ?? 1e9));
  }

  const total = matches.length;
  const page = matches.slice(offset, offset + maxLimit).map((m) => buildCompactSpotSummary(m.spot, refPoint, nowDate));

  return {
    total,
    offset,
    limit: maxLimit,
    parsedIntent: parsed?.isSmart ? {
      station: parsed.station?.name || null,
      prefecture: parsed.prefecture || null,
      category: parsed.category || null,
      brand: parsed.brand || null,
      cuisine: parsed.cuisine || null,
      walkMaxMinutes: parsed.walkMaxMinutes || null,
      openNow: Boolean(parsed.openNow),
      features: parsed.features || [],
      remainingQuery: parsed.remainingQuery || ''
    } : null,
    results: page
  };
}

export function searchStationsCore(stations = [], { q = '', prefecture = '', limit = 20 } = {}) {
  const normQ = normalizeSearchText(q);
  const normPref = prefecture ? normalizePrefecture(prefecture) : '';
  const cap = Math.min(50, Math.max(1, Number(limit) || 20));
  const out = [];
  for (const st of stations) {
    if (normPref && st.prefecture !== normPref) continue;
    if (normQ) {
      const hay = normalizeSearchText(`${st.name} ${st.nameJa || ''} ${st.prefecture || ''} ${st.line || ''}`);
      if (!hay.includes(normQ)) continue;
    }
    out.push(st);
  }
  out.sort((a, b) => (b.count || 0) - (a.count || 0));
  return { total: out.length, results: out.slice(0, cap) };
}

export function listAirportsCore(airports = [], { tw = '', hasRail = null, prefCategoryCounts = {} } = {}) {
  const twCode = String(tw || '').trim().toUpperCase();
  const filtered = airports.filter((ap) => {
    if (twCode && twCode !== 'ALL' && !(ap.twDepartures || []).includes(twCode)) return false;
    if (hasRail === true && !ap.hasRail) return false;
    if (hasRail === false && ap.hasRail) return false;
    return true;
  });
  return {
    total: filtered.length,
    airports: filtered.map((ap) => ({
      code: ap.code,
      name: ap.name,
      nameJa: ap.nameJa,
      prefecture: ap.prefecture,
      region: ap.region,
      lat: ap.lat,
      lng: ap.lng,
      hasRail: Boolean(ap.hasRail),
      isFeatured: Boolean(ap.isFeatured),
      twDepartures: ap.twDepartures || [],
      cityHubStations: ap.cityHubStations || [],
      recommendedStations: ap.recommendedStations || [],
      transitSummary: ap.transitSummary || '',
      prefectureStats: prefCategoryCounts[ap.prefecture] || null
    }))
  };
}

export function scoreLivingCircleCore(anchor, spots = [], stations = [], airports = [], options = {}) {
  if (!anchor || !isValidJapanCoord(anchor.lat, anchor.lng)) return null;
  const radiusMeters = options.radiusMeters ?? 800;
  const airportHubSet = buildAirportHubSet(airports);
  const DRUG_RE = /藥妝|松本清|大國|札幌藥妝|唐吉訶德|Sundrug|Welcia|Sugi/i;
  const BREAKFAST_RE = /咖啡|珈琲|藍瓶|客美多|Komeda|Blue Bottle|松屋|すき家|吉野家|なか卯|麵包|パン|bakery|早餐/i;
  const INDOOR_RE = /(地下街|エキナカ|駅構内|駅ナカ|直結|B[1-3]F|地下[1-3]?階|ルミネ|LUMINE|アトレ|atre|グランスタ|GRANSTA|エキュート|ecute|パルコ|PARCO|マルイ|0101|なんばウォーク|阪急三番街)/i;

  const buckets = {
    cvs: { count: 0, nearest: null, dist: Infinity },
    drugstore: { count: 0, nearest: null, dist: Infinity, brands: new Set() },
    lateNight: { count: 0, nearest: null, dist: Infinity },
    taxFree: { count: 0, nearest: null, dist: Infinity },
    rainy: { count: 0, nearest: null, dist: Infinity },
    breakfast: { count: 0, nearest: null, dist: Infinity }
  };

  const track = (key, spot, dist) => {
    buckets[key].count += 1;
    if (dist < buckets[key].dist) {
      buckets[key].dist = dist;
      buckets[key].nearest = spot;
    }
    if (buckets[key].brands && spot.brand) buckets[key].brands.add(spot.brand);
  };

  const hasFreeBreakfast = anchor.category === '飯店' && extractSpotFeatures(anchor).includes('free_breakfast');

  for (const s of spots) {
    if (!s || (anchor.id && s.id === anchor.id) || !isValidJapanCoord(s.lat, s.lng)) continue;
    if (Math.abs(s.lat - anchor.lat) > 0.012 || Math.abs(s.lng - anchor.lng) > 0.015) continue;
    const dist = calculateDistance(anchor.lat, anchor.lng, s.lat, s.lng);
    if (dist > radiusMeters) continue;

    if (s.category === '便利商店') track('cvs', s, dist);
    if (s.category === '購物藥妝') {
      if (DRUG_RE.test(`${s.brand || ''} ${s.name || ''} ${s.subcategory || ''}`)) track('drugstore', s, dist);
      const feats = extractSpotFeatures(s);
      if (feats.includes('tax_free') || feats.includes('zero_tax_fee')) track('taxFree', s, dist);
    }
    if (dist <= 650 && (s.category === '便利商店' || /24小時|24時間|翌/.test(s.openingHours || '') || /唐吉訶德|一蘭|すき家|松屋|なか卯|吉野家/.test(s.brand || ''))) {
      track('lateNight', s, dist);
    }
    if (dist <= 450 && (s.walkMinutes ?? 99) <= 3 && INDOOR_RE.test(`${s.name || ''} ${s.nameJa || ''} ${s.address || ''}`)) {
      track('rainy', s, dist);
    }
    if (dist <= 600 && (s.category === '美食餐廳' || s.category === 'Tabelog名店') && BREAKFAST_RE.test(`${s.brand || ''} ${s.name || ''} ${s.cuisine || ''}`)) {
      track('breakfast', s, dist);
    }
  }

  let minHubDist = Infinity;
  let nearestHubName = '';
  for (const st of stations) {
    if (!airportHubSet.has(st.name) || !isValidJapanCoord(st.lat, st.lng)) continue;
    const d = calculateDistance(anchor.lat, anchor.lng, st.lat, st.lng);
    if (d < minHubDist) {
      minHubDist = d;
      nearestHubName = st.name;
    }
  }
  const scoreDC = (dist, count, idealDist, maxDist, idealCount) => {
    if (count === 0 || !Number.isFinite(dist)) return 0;
    const dRatio = dist <= idealDist ? 1 : Math.max(0, 1 - (dist - idealDist) / (maxDist - idealDist));
    return Math.round((dRatio * 0.65 + Math.min(1, count / idealCount) * 0.35) * 100);
  };
  const airportScore = Number.isFinite(minHubDist)
    ? minHubDist <= 400 ? 100 : minHubDist <= 700 ? 82 : minHubDist <= 1500 ? 60 : minHubDist <= 3000 ? 35 : 15
    : 0;

  const rawScores = {
    cvs: scoreDC(buckets.cvs.dist, buckets.cvs.count, 150, 650, 3),
    drugstore: Math.min(100, scoreDC(buckets.drugstore.dist, buckets.drugstore.count, 200, 800, 2) + (buckets.drugstore.brands.size >= 2 ? 12 : 0)),
    airport: airportScore,
    lateNight: scoreDC(buckets.lateNight.dist, buckets.lateNight.count, 180, 650, 4),
    taxFree: scoreDC(buckets.taxFree.dist, buckets.taxFree.count, 250, 800, 3),
    rainy: scoreDC(buckets.rainy.dist, buckets.rainy.count, 150, 450, 2),
    breakfast: hasFreeBreakfast ? Math.max(85, scoreDC(buckets.breakfast.dist, buckets.breakfast.count, 200, 600, 2)) : scoreDC(buckets.breakfast.dist, buckets.breakfast.count, 200, 600, 3)
  };

  let weightedSum = 0;
  const dimensions = LIVING_CIRCLE_DIMENSIONS.map((d) => {
    const score = rawScores[d.key];
    weightedSum += (score * LIVING_CIRCLE_WEIGHTS[d.key]) / 100;
    const b = buckets[d.key];
    const nearestMeters = d.key === 'airport'
      ? (Number.isFinite(minHubDist) ? Math.round(minHubDist) : null)
      : (b && Number.isFinite(b.dist) ? Math.round(b.dist) : null);
    return {
      key: d.key,
      label: d.label,
      weight: d.weight,
      score,
      count: d.key === 'airport' ? (airportScore >= 60 ? 1 : 0) : (b?.count || 0),
      nearestName: d.key === 'airport' ? nearestHubName : (b?.nearest?.name || ''),
      nearestMeters
    };
  });
  const totalScore = Math.max(0, Math.min(100, Math.round(weightedSum)));
  const grade = totalScore >= 85 ? 'S' : totalScore >= 72 ? 'A' : totalScore >= 55 ? 'B' : totalScore >= 38 ? 'C' : 'D';
  return { totalScore, grade, radiusMeters, weights: LIVING_CIRCLE_WEIGHTS, dimensions };
}

export function findDetourSupplyCore(origin, destHotel, spots = [], maxDetourMeters = 250) {
  return findDetourSupplies(origin, destHotel, spots, { maxDetourMeters: Math.min(1000, Math.max(50, Number(maxDetourMeters) || 250)) });
}

export function checkTaxFreeRulesCore(query = '') {
  const q = String(query || '').trim();
  if (!q) {
    return {
      platforms: Object.values(TAX_FREE_PLATFORMS),
      zeroFeeBrands: TAX_FREE_BRAND_RULES.filter((r) => r.zeroFeeEligible).map((r) => ({
        id: r.id,
        name: r.name,
        label: r.name,
        platform: TAX_FREE_PLATFORMS[r.platformId]?.name || '',
        taxFreeScope: r.taxFreeScope,
        feeNote: r.feeNote || ''
      }))
    };
  }
  const rule = matchTaxFreeBrandRule({ name: q, brand: q, category: '購物藥妝' });
  if (!rule) return { matched: false, query: q, rule: null };
  return {
    matched: true,
    query: q,
    rule: {
      id: rule.id,
      name: rule.name,
      label: rule.name,
      platform: TAX_FREE_PLATFORMS[rule.platformId]?.name || '',
      zeroFeeEligible: Boolean(rule.zeroFeeEligible),
      taxFreeScope: rule.taxFreeScope,
      feeType: rule.feeType,
      feeValue: rule.feeValue,
      feeNote: rule.feeNote || '',
      couponSummary: rule.couponSummary || ''
    }
  };
}

export function planDayHealthCheckCore(spotList = [], { tripStartDate = '', targetDay = 'all' } = {}) {
  const spotsById = new Map();
  const spotIds = [];
  const schedule = {};
  const capped = Array.isArray(spotList) ? spotList.slice(0, 50) : [];
  for (const item of capped) {
    if (!item || !item.id) continue;
    spotsById.set(item.id, item);
    spotIds.push(item.id);
    if (item.day || item.slot) {
      schedule[item.id] = { day: item.day ? Number(item.day) : null, slot: item.slot || '' };
    }
  }
  return evaluateItineraryHealth({ spotIds, schedule, tripStartDate }, spotsById, targetDay);
}
