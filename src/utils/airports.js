import airportsData from '../data/airports.json';

export const AIRPORT_BY_CODE = airportsData.reduce((acc, ap) => {
  acc[ap.code] = ap;
  return acc;
}, {});

const PREF_AIRPORT_COUNTS = airportsData.reduce((acc, ap) => {
  if (ap.prefecture) acc[ap.prefecture] = (acc[ap.prefecture] || 0) + 1;
  return acc;
}, {});

/**
 * 判斷是否屬於「與主要樞紐共用都道府縣但位於不同城市／離島」之機場（如 ISG、SHI、HKD、AKJ），
 * 點擊免稅採買／落地第一餐時應飛往機場座標而非縣廳／首府中心
 */
export function isSubHubAirport(ap) {
  if (!ap || !ap.prefecture) return false;
  return (PREF_AIRPORT_COUNTS[ap.prefecture] || 0) > 1 && ap.isFeatured === false;
}

export function formatAirportShortName(name = '') {
  return String(name)
    .replace('國際機場', '機場')
    .replace('（新特麗亞）', '')
    .replace('（愛媛）', '');
}

export function getAirportTransitMeta(ap) {
  if (!ap) return { icon: '🚌', label: '🚌 機場巴士接駁', mode: 'bus' };
  const hasRail = Boolean(ap.hasRail);
  const cityHubs = Array.isArray(ap.cityHubStations) ? ap.cityHubStations : [];
  if (hasRail) return { icon: '🚆', label: '🚆 電車直達', mode: 'rail' };
  if (cityHubs.length === 0) return { icon: '🚗', label: '🚗 離島無鐵道・建議自駕', mode: 'island' };
  return { icon: '🚌', label: '🚌 機場巴士接駁', mode: 'bus' };
}
