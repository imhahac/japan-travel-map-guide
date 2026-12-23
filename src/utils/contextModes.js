/**
 * 旅途情境一鍵快篩模式 (Context Preset Modes)
 * - late_night: 深夜急救（24H / 營業至 23:00+ / 唐吉訶德 / 便利商店 / 宵夜連鎖）
 * - rainy_indoor: 雨天備案（嚴格比對車站共構・地下街直結關鍵字且步行 <= 3 分鐘）
 * - airport_arrival: 機場快線直達樞紐生活圈
 */

import airportsData from '../data/airports.json';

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

const INDOOR_DIRECT_REGEX = /(地下街|エキナカ|駅構内|駅ナカ|直結|B[1-3]F|地下[1-3]?階|ルミネ|LUMINE|アトレ|atre|シャポー|Shapo|グランスタ|GRANSTA|ヤエチカ|エチカ|Echika|エキュート|ecute|パルコ|PARCO|オーパ|OPA|マルイ|0101|京王モール|サブナード|なんばウォーク|クリスタ長堀|ホワイティ|ディアモール|阪急三番街|ポルタ|ゼスト|アピア|サカエチカ|エスカ|天地下)/i;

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

function hasLateNightClosing(openingHours = '') {
  if (!openingHours) return false;
  if (/24小時|24時間|24\/7|翌/.test(openingHours)) return true;
  const endMatches = [...openingHours.matchAll(/[～〜~-]\s*(\d{1,2}):\d{2}/g)];
  return endMatches.some((m) => {
    const h = parseInt(m[1], 10);
    return h >= 23 || h <= 4;
  });
}

export function spotMatchesContextScene(spot, sceneId = 'all') {
  if (!sceneId || sceneId === 'all') return true;
  if (!spot) return false;

  if (sceneId === 'late_night') {
    const hours = String(spot.openingHours || '').trim();
    const hasExplicitHours = /[～〜~-]/.test(hours);
    const tagsStr = Array.isArray(spot.tags) ? spot.tags.join(' ') : String(spot.tags || '');
    if (/24小時|24時間/.test(`${hours} ${spot.notes || ''} ${tagsStr}`)) {
      return true;
    }
    if (hasLateNightClosing(hours)) return true;
    if (hasExplicitHours) return false;
    if (spot.category === '便利商店') return true;
    if (/唐吉訶德|一蘭|すき家|松屋|なか卯|吉野家/.test(spot.brand || '')) return true;
    return false;
  }

  if (sceneId === 'rainy_indoor') {
    const text = `${spot.name || ''} ${spot.nameJa || ''} ${spot.address || ''}`;
    const walk = typeof spot.walkMinutes === 'number' ? spot.walkMinutes : 99;
    return walk <= 3 && INDOOR_DIRECT_REGEX.test(text);
  }

  if (sceneId === 'airport_arrival') {
    const st = spot.nearestStation || '';
    const walk = typeof spot.walkMinutes === 'number' ? spot.walkMinutes : 99;
    return walk <= 8 && AIRPORT_EXPRESS_HUB_STATIONS.has(st);
  }

  return true;
}
