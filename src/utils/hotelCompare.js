/**
 * v0.4.0 飯店「500m 生活圈」PK 比較純函式計算引擎
 * - 支援 2~3 間候選飯店即時對比 500m 內樞紐車站、美食、購物藥妝與便利商店數
 * - 自動萃取旅途核心設施標籤並計算各列最優勝出項目
 */

import { calculateDistance } from './geo.js';
import { extractSpotFeatures } from './features.js';

export const MAX_COMPARE_HOTELS = 3;
export const COMPARE_RADIUS_METERS = 500;

/**
 * 針對單一飯店計算 500m 生活圈周邊真實統計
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
      features: []
    };
  }

  let nearbyStationsCount = 0;
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    if (typeof st.lat !== 'number' || typeof st.lng !== 'number') continue;
    if (calculateDistance(hotel.lat, hotel.lng, st.lat, st.lng) <= radiusMeters) {
      nearbyStationsCount++;
    }
  }

  let foodCount = 0;
  let shoppingCount = 0;
  let convenienceCount = 0;

  for (let i = 0; i < allSpots.length; i++) {
    const s = allSpots[i];
    if (!s || s.id === hotel.id || typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    if (s.category !== '美食餐廳' && s.category !== '米其林餐廳' && s.category !== '購物藥妝' && s.category !== '便利商店') continue;
    if (calculateDistance(hotel.lat, hotel.lng, s.lat, s.lng) <= radiusMeters) {
      if (s.category === '美食餐廳' || s.category === '米其林餐廳') foodCount++;
      else if (s.category === '購物藥妝') shoppingCount++;
      else if (s.category === '便利商店') convenienceCount++;
    }
  }

  return {
    hotel,
    walkMinutes: typeof hotel.walkMinutes === 'number' ? hotel.walkMinutes : null,
    nearbyStationsCount,
    foodCount,
    shoppingCount,
    convenienceCount,
    totalAmenities: foodCount + shoppingCount + convenienceCount,
    features: extractSpotFeatures(hotel)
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
      totalAmenities: findMaxWinnerIds((r) => r.totalAmenities)
    }
  };
}
