/**
 * 旅途情境一鍵快篩模式 (Context Preset Modes)
 * - late_night: 深夜急救（24H / 營業至 23:00+ / 唐吉訶德 / 便利商店 / 宵夜連鎖）
 * - rainy_indoor: 雨天備案（嚴格比對車站共構・地下街直結關鍵字且步行 <= 3 分鐘）
 * - airport_arrival: 機場快線直達樞紐生活圈
 */

import airportsData from '../data/airports.json';
import { INDOOR_DIRECT_REGEX, isLateNightSpot, isRainyIndoorSpot } from './core/sceneMatchers.js';

export { INDOOR_DIRECT_REGEX };

export const CONTEXT_SCENE_MODES = [
  {
    id: 'late_night',
    label: '🌙 深夜急救',
    title: '篩選 24H 或夜間營業之美食、唐吉訶德與便利商店'
  },
  {
    id: 'rainy_indoor',
    label: '☔ 雨天地下直結',
    title: '篩選位於百貨／地下街／車站共構且步行 3 分鐘內之門市'
  },
  {
    id: 'airport_arrival',
    label: '✈️ 機場快線樞紐',
    title: '篩選鄰近台灣直飛機場接駁直達車站之門市與飯店'
  }
];

const CORE_AIRPORT_EXPRESS_STATIONS = [
  '東京站', '品川站', '新宿站', '澀谷站', '上野站', '日暮里站', '池袋站', '橫濱站',
  '難波站', '大阪站', '梅田站', '新大阪站', '天王寺站', '京都站',
  '名古屋站', '札幌站', '博多站', '縣廳前站'
];

export const AIRPORT_EXPRESS_HUB_STATIONS = new Set([
  ...CORE_AIRPORT_EXPRESS_STATIONS,
  ...airportsData
    .filter((ap) => Boolean(ap.hasRail))
    .flatMap((ap) => (Array.isArray(ap.cityHubStations) ? ap.cityHubStations : []))
]);

export function spotMatchesContextScene(spot, sceneId = 'all') {
  if (!sceneId || sceneId === 'all') return true;
  if (!spot) return false;

  if (sceneId === 'late_night') {
    return isLateNightSpot(spot);
  }

  if (sceneId === 'rainy_indoor') {
    return isRainyIndoorSpot(spot);
  }

  if (sceneId === 'airport_arrival') {
    const st = spot.nearestStation || '';
    const walk = typeof spot.walkMinutes === 'number' ? spot.walkMinutes : 99;
    return walk <= 8 && AIRPORT_EXPRESS_HUB_STATIONS.has(st);
  }

  return true;
}
