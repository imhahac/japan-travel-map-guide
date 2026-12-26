/**
 * 「回飯店順路補給」走廊演算法
 * 計算從「目前位置 / 車站 / 店家」回到「目標飯店」直線走廊中，
 * 繞路距離 detourMeters <= maxDetourMeters (預設 250m，約步行 3 分鐘) 的最順路門市。
 */

import { calculateDistance } from './geo.js';
import { isLateNightSpot } from './core/sceneMatchers.js';

export const DEFAULT_MAX_DETOUR_METERS = 250;

export function computeDetourMeters(origin, candidate, dest) {
  const direct = calculateDistance(origin.lat, origin.lng, dest.lat, dest.lng);
  const via =
    calculateDistance(origin.lat, origin.lng, candidate.lat, candidate.lng) +
    calculateDistance(candidate.lat, candidate.lng, dest.lat, dest.lng);
  return {
    directMeters: Math.round(direct),
    viaMeters: Math.round(via),
    detourMeters: Math.max(0, Math.round(via - direct))
  };
}

/**
 * 找出「從 origin 回 hotel」沿途最順路的超商 / 藥妝 / 宵夜各 1 處
 */
export function findDetourSupplies(origin, hotel, allSpots = [], options = {}) {
  const maxDetourMeters = options.maxDetourMeters ?? DEFAULT_MAX_DETOUR_METERS;
  if (
    !origin || typeof origin.lat !== 'number' || typeof origin.lng !== 'number' ||
    !hotel || typeof hotel.lat !== 'number' || typeof hotel.lng !== 'number'
  ) {
    return null;
  }

  const directMeters = Math.round(calculateDistance(origin.lat, origin.lng, hotel.lat, hotel.lng));
  // 若距離太遠（超過 6km，建議直接搭車）或幾乎就在飯店門口（< 80m），仍提示明確訊息
  if (directMeters < 50) {
    return { directMeters, tooClose: true, tooFar: false, items: [], gmapsUrl: '' };
  }

  const latPad = Math.max(0.004, maxDetourMeters / 100000);
  const midLat = (origin.lat + hotel.lat) / 2;
  const lngPad = Math.max(0.005, maxDetourMeters / (100000 * Math.max(0.5, Math.cos((midLat * Math.PI) / 180))));
  const minLat = Math.min(origin.lat, hotel.lat) - latPad;
  const maxLat = Math.max(origin.lat, hotel.lat) + latPad;
  const minLng = Math.min(origin.lng, hotel.lng) - lngPad;
  const maxLng = Math.max(origin.lng, hotel.lng) + lngPad;

  let bestCvs = null;
  let bestDrug = null;
  let bestLate = null;

  const consider = (cur, next) => (!cur || next.detourMeters < cur.detourMeters ? next : cur);

  for (let i = 0; i < allSpots.length; i++) {
    const s = allSpots[i];
    if (!s || s.id === hotel.id || s.id === origin.id) continue;
    if (typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    if (s.lat < minLat || s.lat > maxLat || s.lng < minLng || s.lng > maxLng) continue;

    const metrics = computeDetourMeters(origin, s, hotel);
    if (metrics.detourMeters > maxDetourMeters) continue;
    const entry = {
      spot: s,
      ...metrics,
      detourWalkMins: Math.max(0, Math.round((metrics.detourMeters * 1.25) / 80)),
      stars: metrics.detourMeters <= 60 ? 5 : metrics.detourMeters <= 120 ? 4 : metrics.detourMeters <= 180 ? 3 : 2
    };

    if (s.category === '便利商店') {
      bestCvs = consider(bestCvs, { ...entry, kind: 'cvs', kindLabel: '🏪 超商' });
    } else if (s.category === '購物藥妝' && /藥妝|松本清|大國|札幌藥妝|唐吉訶德|Sundrug|Welcia|Sugi/i.test(`${s.brand || ''} ${s.name || ''}`)) {
      bestDrug = consider(bestDrug, { ...entry, kind: 'drugstore', kindLabel: '💊 藥妝' });
    } else if (isLateNightSpot(s) && s.category !== '便利商店') {
      bestLate = consider(bestLate, { ...entry, kind: 'late_night', kindLabel: '🌙 宵夜' });
    }
  }

  const items = [bestCvs, bestDrug, bestLate].filter(Boolean);
  const waypoints = items.map((it) => `${it.spot.lat},${it.spot.lng}`).join('|');
  const gmapsUrl =
    `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}` +
    `&destination=${hotel.lat},${hotel.lng}` +
    `${waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : ''}` +
    `&travelmode=walking`;

  return {
    directMeters,
    tooClose: false,
    tooFar: directMeters > 4500,
    maxDetourMeters,
    items,
    gmapsUrl
  };
}
