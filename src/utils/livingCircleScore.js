/**
 * 7 維度「在地生活圈便利度」雷達評分引擎 (0–100)
 * 依台灣旅客實際確認之權重配置：
 *   超商 18 / 藥妝 18 / 機場直達 18 / 深夜宵夜 14 / 免稅購物 14 / 雨天地下 10 / 早餐咖啡 8
 */

import { calculateDistance } from './geo.js';
import { extractSpotFeatures } from './features.js';
import { AIRPORT_EXPRESS_HUB_STATIONS, spotMatchesContextScene } from './contextModes.js';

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

const DRUGSTORE_REGEX = /藥妝|松本清|大國|札幌藥妝|唐吉訶德|Sundrug|Welcia|Sugi/i;
const BREAKFAST_CAFE_REGEX = /咖啡|珈琲|藍瓶|客美多|Komeda|Blue Bottle|松屋|すき家|吉野家|なか卯|麵包|パン|bakery|早餐/i;

function scoreDistanceAndCount(nearestDist, count, idealDist = 150, maxDist = 800, idealCount = 3) {
  if (count === 0 || !Number.isFinite(nearestDist)) return 0;
  const distRatio = nearestDist <= idealDist
    ? 1
    : Math.max(0, 1 - (nearestDist - idealDist) / (maxDist - idealDist));
  const countRatio = Math.min(1, count / idealCount);
  return Math.round((distRatio * 0.65 + countRatio * 0.35) * 100);
}

/**
 * 計算單一焦點（飯店 / 車站 / 自訂座標）之 7 維度生活圈便利度雷達資料
 * @param {{ lat: number, lng: number, id?: string, name?: string, category?: string, tags?: any, features?: Array }} anchor
 * @param {Array} allSpots
 * @param {Array} stations
 * @param {{ radiusMeters?: number }} options
 */
export function computeLivingCircleProfile(anchor, allSpots = [], stations = [], options = {}) {
  const radiusMeters = options.radiusMeters ?? 800;
  if (!anchor || typeof anchor.lat !== 'number' || typeof anchor.lng !== 'number') {
    return {
      totalScore: 0,
      grade: '—',
      dimensions: LIVING_CIRCLE_DIMENSIONS.map((d) => ({ ...d, score: 0, weighted: 0, count: 0, nearestSpot: null, nearestMeters: null, walkMinutes: null }))
    };
  }

  const buckets = {
    cvs: { count: 0, nearest: null, dist: Infinity, brands: new Set() },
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
    if (buckets[key].brands && spot.brand) {
      buckets[key].brands.add(spot.brand);
    }
  };

  const anchorFeatures = anchor.category === '飯店' ? extractSpotFeatures(anchor) : [];
  const hasHotelFreeBreakfast = anchorFeatures.includes('free_breakfast');

  for (let i = 0; i < allSpots.length; i++) {
    const s = allSpots[i];
    if (!s || (anchor.id && s.id === anchor.id) || typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    if (Math.abs(s.lat - anchor.lat) > 0.012 || Math.abs(s.lng - anchor.lng) > 0.015) continue;

    const dist = calculateDistance(anchor.lat, anchor.lng, s.lat, s.lng);
    if (dist > radiusMeters) continue;

    if (s.category === '便利商店') {
      track('cvs', s, dist);
    }

    if (s.category === '購物藥妝') {
      if (DRUGSTORE_REGEX.test(`${s.brand || ''} ${s.name || ''} ${s.subcategory || ''}`)) {
        track('drugstore', s, dist);
      }
      const feats = extractSpotFeatures(s);
      if (feats.includes('tax_free') || feats.includes('zero_tax_fee')) {
        track('taxFree', s, dist);
      }
    }

    if (dist <= 650 && spotMatchesContextScene(s, 'late_night')) {
      track('lateNight', s, dist);
    }

    if (dist <= 450 && spotMatchesContextScene(s, 'rainy_indoor')) {
      track('rainy', s, dist);
    }

    if (dist <= 600 && (s.category === '美食餐廳' || s.category === 'Tabelog名店') && BREAKFAST_CAFE_REGEX.test(`${s.brand || ''} ${s.name || ''} ${s.cuisine || ''}`)) {
      track('breakfast', s, dist);
    }
  }

  // Airport direct-rail hub proximity
  let minHubDist = Infinity;
  let nearestHubName = '';
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    if (!st || !AIRPORT_EXPRESS_HUB_STATIONS.has(st.name) || typeof st.lat !== 'number' || typeof st.lng !== 'number') continue;
    const d = calculateDistance(anchor.lat, anchor.lng, st.lat, st.lng);
    if (d < minHubDist) {
      minHubDist = d;
      nearestHubName = st.name;
    }
  }
  const airportScore = Number.isFinite(minHubDist)
    ? minHubDist <= 400 ? 100 : minHubDist <= 700 ? 82 : minHubDist <= 1500 ? 60 : minHubDist <= 3000 ? 35 : 15
    : 0;

  const rawScores = {
    cvs: scoreDistanceAndCount(buckets.cvs.dist, buckets.cvs.count, 150, 650, 3),
    drugstore: Math.min(100, scoreDistanceAndCount(buckets.drugstore.dist, buckets.drugstore.count, 200, 800, 2) + (buckets.drugstore.brands.size >= 2 ? 12 : 0)),
    airport: airportScore,
    lateNight: scoreDistanceAndCount(buckets.lateNight.dist, buckets.lateNight.count, 180, 650, 4),
    taxFree: scoreDistanceAndCount(buckets.taxFree.dist, buckets.taxFree.count, 250, 800, 3),
    rainy: scoreDistanceAndCount(buckets.rainy.dist, buckets.rainy.count, 150, 450, 2),
    breakfast: hasHotelFreeBreakfast
      ? Math.max(85, scoreDistanceAndCount(buckets.breakfast.dist, buckets.breakfast.count, 200, 600, 2))
      : scoreDistanceAndCount(buckets.breakfast.dist, buckets.breakfast.count, 200, 600, 3)
  };

  let totalWeighted = 0;
  const dimensions = LIVING_CIRCLE_DIMENSIONS.map((dim) => {
    const score = rawScores[dim.key];
    const weighted = (score * dim.weight) / 100;
    totalWeighted += weighted;
    const bucket = buckets[dim.key];
    const nearestMeters = dim.key === 'airport'
      ? (Number.isFinite(minHubDist) ? Math.round(minHubDist) : null)
      : (bucket && Number.isFinite(bucket.dist) ? Math.round(bucket.dist) : null);
    const walkMinutes = nearestMeters !== null ? Math.max(1, Math.ceil((nearestMeters * 1.25) / 80)) : null;

    return {
      ...dim,
      score,
      weighted: Number(weighted.toFixed(1)),
      count: dim.key === 'airport' ? (airportScore >= 60 ? 1 : 0) : (bucket?.count || 0),
      nearestSpot: dim.key === 'airport' ? (nearestHubName ? { name: nearestHubName } : null) : (bucket?.nearest || null),
      nearestMeters,
      walkMinutes,
      note: dim.key === 'breakfast'
        ? (hasHotelFreeBreakfast ? '飯店含免費早餐' : '依已收錄咖啡／早點估算')
        : ''
    };
  });

  const totalScore = Math.max(0, Math.min(100, Math.round(totalWeighted)));
  const grade = totalScore >= 85 ? 'S' : totalScore >= 72 ? 'A' : totalScore >= 55 ? 'B' : totalScore >= 38 ? 'C' : 'D';

  return { totalScore, grade, radiusMeters, dimensions, hasHotelFreeBreakfast };
}
