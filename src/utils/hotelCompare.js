/**
 * v0.4.0 飯店「500m 生活圈」PK 比較純函式計算引擎
 * - 支援 2~3 間候選飯店即時對比 500m 內樞紐車站、美食、購物藥妝與便利商店數
 * - 自動萃取旅途核心設施標籤並計算各列最優勝出項目
 */

import { calculateDistance } from './geo.js';
import { extractSpotFeatures } from './features.js';
import { AIRPORT_EXPRESS_HUB_STATIONS, spotMatchesContextScene } from './contextModes.js';

export const MAX_COMPARE_HOTELS = 3;
export const COMPARE_RADIUS_METERS = 500;
export const SHOPPING_DIVERSITY_RADIUS_METERS = 800;
export const PRESTIGE_RADIUS_METERS = 1000;

function determineHotelBestForLabel({ walkMinutes, isAirportHub, gourmetPrestigeCount, lateNightCount, shoppingBrandCount }) {
  if (isAirportHub && walkMinutes !== null && walkMinutes <= 5) return '✈️ 機場直達首選';
  if (gourmetPrestigeCount >= 3) return '🏆 美食名店探索';
  if (lateNightCount >= 4 && shoppingBrandCount >= 3) return '🌙 夜貓掃貨勝地';
  if (shoppingBrandCount >= 4) return '🛍️ 採買機能最強';
  if (walkMinutes !== null && walkMinutes <= 3) return '🚇 交通極近便利';
  return '✨ 綜合均衡機能';
}

/**
 * 針對單一飯店計算 500m 生活圈與黃金三角 4 維度真實統計
 */
export function computeHotelSurroundingMetrics(hotel, allSpots = [], stations = [], radiusMeters = COMPARE_RADIUS_METERS) {
  if (!hotel || typeof hotel.lat !== 'number' || typeof hotel.lng !== 'number') {
    return {
      hotel,
      walkMinutes: hotel?.walkMinutes ?? null,
      nearbyStationsCount: 0,
      foodCount: 0,
      shoppingCount: 0,
      convenienceCount: 0,
      totalAmenities: 0,
      lateNightCount: 0,
      gourmetPrestigeCount: 0,
      shoppingBrandCount: 0,
      isAirportHub: false,
      goldenScore: 0,
      bestForLabel: '—',
      features: []
    };
  }

  let nearbyStationsCount = 0;
  let nearbyAirportHubStation = AIRPORT_EXPRESS_HUB_STATIONS.has(hotel.nearestStation || '');
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    if (typeof st.lat !== 'number' || typeof st.lng !== 'number') continue;
    const dSt = calculateDistance(hotel.lat, hotel.lng, st.lat, st.lng);
    if (dSt <= radiusMeters) {
      nearbyStationsCount++;
    }
    if (!nearbyAirportHubStation && dSt <= 650 && AIRPORT_EXPRESS_HUB_STATIONS.has(st.name || '')) {
      nearbyAirportHubStation = true;
    }
  }

  let foodCount = 0;
  let shoppingCount = 0;
  let convenienceCount = 0;
  let lateNightCount = 0;
  let gourmetPrestigeCount = 0;
  const nearbyShoppingBrands = new Set();
  const maxCheckRadius = Math.max(radiusMeters, SHOPPING_DIVERSITY_RADIUS_METERS, PRESTIGE_RADIUS_METERS);

  for (let i = 0; i < allSpots.length; i++) {
    const s = allSpots[i];
    if (!s || s.id === hotel.id || typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    if (
      s.category !== '美食餐廳' &&
      s.category !== '米其林餐廳' &&
      s.category !== 'Tabelog名店' &&
      s.category !== '購物藥妝' &&
      s.category !== '便利商店'
    ) {
      continue;
    }
    const dist = calculateDistance(hotel.lat, hotel.lng, s.lat, s.lng);
    if (dist > maxCheckRadius) continue;

    if (dist <= radiusMeters) {
      if (s.category === '美食餐廳' || s.category === '米其林餐廳' || s.category === 'Tabelog名店') foodCount++;
      else if (s.category === '購物藥妝') shoppingCount++;
      else if (s.category === '便利商店') convenienceCount++;

      if (spotMatchesContextScene(s, 'late_night')) {
        lateNightCount++;
      }
    }

    if (dist <= SHOPPING_DIVERSITY_RADIUS_METERS && s.category === '購物藥妝' && s.brand) {
      nearbyShoppingBrands.add(s.brand);
    }

    if (dist <= PRESTIGE_RADIUS_METERS && (s.category === '米其林餐廳' || s.category === 'Tabelog名店')) {
      gourmetPrestigeCount++;
    }
  }

  const walkMinutes = hotel.nearestStation !== '周邊生活圈' && Number.isFinite(hotel.walkMinutes) ? hotel.walkMinutes : null;
  const shoppingBrandCount = nearbyShoppingBrands.size;

  const trafficPts =
    Math.min(15, Math.max(0, walkMinutes !== null ? (10 - walkMinutes) * 1.5 : 0)) +
    (nearbyAirportHubStation ? 10 : 0);
  const gourmetPts = Math.min(15, foodCount * 1.5) + Math.min(10, gourmetPrestigeCount * 2.5);
  const lateNightPts = Math.min(15, lateNightCount * 2) + Math.min(10, convenienceCount * 3);
  const shoppingPts = Math.min(15, shoppingCount * 2) + Math.min(10, shoppingBrandCount * 2.5);
  const goldenScore = Math.max(0, Math.min(100, Math.round(trafficPts + gourmetPts + lateNightPts + shoppingPts)));

  const bestForLabel = determineHotelBestForLabel({
    walkMinutes,
    isAirportHub: nearbyAirportHubStation,
    gourmetPrestigeCount,
    lateNightCount,
    shoppingBrandCount
  });

  const spotFeatures = extractSpotFeatures(hotel, { forceRecompute: true });
  return {
    hotel,
    walkMinutes,
    nearbyStationsCount,
    foodCount,
    shoppingCount,
    convenienceCount,
    totalAmenities: foodCount + shoppingCount + convenienceCount,
    lateNightCount,
    gourmetPrestigeCount,
    shoppingBrandCount,
    isAirportHub: nearbyAirportHubStation,
    goldenScore,
    bestForLabel,
    features: spotFeatures
  };
}

/**
 * 比較 2~3 間飯店並標記每項指標之勝出者 ID（若全部相等則不標記勝出）
 */
export function compareHotelsSurrounding(hotels = [], allSpots = [], stations = [], radiusMeters = COMPARE_RADIUS_METERS) {
  const validHotels = (hotels || []).filter((h) => h && h.id).slice(0, MAX_COMPARE_HOTELS);
  const rows = validHotels.map((h) => computeHotelSurroundingMetrics(h, allSpots, stations, radiusMeters));

  const findMaxWinnerIds = (getter) => {
    const vals = rows.map(getter);
    const max = Math.max(...vals);
    if (max <= 0) return new Set();
    const min = Math.min(...vals);
    if (max === min) return new Set();
    return new Set(rows.filter((r) => getter(r) === max).map((r) => r.hotel.id));
  };

  const walkVals = rows.map((r) => (r.walkMinutes !== null ? r.walkMinutes : Infinity));
  const minWalk = Math.min(...walkVals);
  const maxWalk = Math.max(...walkVals.filter((v) => Number.isFinite(v)));
  const walkWinnerIds =
    rows.length >= 2 && Number.isFinite(minWalk) && minWalk !== maxWalk
      ? new Set(rows.filter((r) => r.walkMinutes === minWalk).map((r) => r.hotel.id))
      : new Set();

  return {
    radiusMeters,
    items: rows,
    winners: {
      walkMinutes: walkWinnerIds,
      nearbyStationsCount: findMaxWinnerIds((r) => r.nearbyStationsCount),
      foodCount: findMaxWinnerIds((r) => r.foodCount),
      shoppingCount: findMaxWinnerIds((r) => r.shoppingCount),
      convenienceCount: findMaxWinnerIds((r) => r.convenienceCount),
      totalAmenities: findMaxWinnerIds((r) => r.totalAmenities),
      lateNightCount: findMaxWinnerIds((r) => r.lateNightCount),
      gourmetPrestigeCount: findMaxWinnerIds((r) => r.gourmetPrestigeCount),
      shoppingBrandCount: findMaxWinnerIds((r) => r.shoppingBrandCount),
      goldenScore: findMaxWinnerIds((r) => r.goldenScore)
    }
  };
}

/**
 * 萃取單一飯店 600m 內最實用「飯店周邊機能補給包」（最近超商、藥妝、深夜覓食）
 */
export function extractHotelSupplyBundle(hotel, allSpots = [], radiusMeters = 600) {
  if (!hotel || typeof hotel.lat !== 'number' || typeof hotel.lng !== 'number') {
    return null;
  }

  let nearestConvenience = null;
  let nearestDrugstore = null;
  let nearestLateNight = null;
  let nearestFood = null;

  for (let i = 0; i < allSpots.length; i++) {
    const s = allSpots[i];
    if (!s || s.id === hotel.id || typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    const dist = calculateDistance(hotel.lat, hotel.lng, s.lat, s.lng);
    if (dist > radiusMeters) continue;

    if (s.category === '便利商店') {
      if (!nearestConvenience || dist < nearestConvenience.distMeters) {
        nearestConvenience = { spot: s, distMeters: Math.round(dist) };
      }
      continue;
    }

    if (
      s.category === '購物藥妝' &&
      (s.subcategory === '藥妝量販' || /藥妝|藥局|松本清|大國|唐吉訶德|SUNDRUG|SUGI|COSMOS|Welcia|Cocokara/i.test(`${s.brand || ''} ${s.name || ''}`))
    ) {
      if (!nearestDrugstore || dist < nearestDrugstore.distMeters) {
        nearestDrugstore = { spot: s, distMeters: Math.round(dist) };
      }
    }

    const isFood = s.category === '美食餐廳' || s.category === 'Tabelog名店' || s.category === '米其林餐廳';
    if (isFood) {
      if (spotMatchesContextScene(s, 'late_night')) {
        if (!nearestLateNight || dist < nearestLateNight.distMeters) {
          nearestLateNight = { spot: s, distMeters: Math.round(dist) };
        }
      }
      if (!nearestFood || dist < nearestFood.distMeters) {
        nearestFood = { spot: s, distMeters: Math.round(dist) };
      }
    }
  }

  const diningPick = nearestLateNight || nearestFood;
  const uniqueSpots = [hotel];
  const seen = new Set([hotel.id]);
  for (const item of [nearestConvenience, nearestDrugstore, diningPick]) {
    if (item?.spot && !seen.has(item.spot.id)) {
      seen.add(item.spot.id);
      uniqueSpots.push(item.spot);
    }
  }

  return {
    radiusMeters,
    nearestConvenience,
    nearestDrugstore,
    nearestLateNight,
    diningPick,
    bundleSpots: uniqueSpots,
    hasAnyNearby: Boolean(nearestConvenience || nearestDrugstore || diningPick)
  };
}
