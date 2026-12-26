/**
 * 零外部資料依賴之情境判斷純函式（供 contextModes.js、detourSupply.js 與 travelApiCore.js 共用）
 */

export const INDOOR_DIRECT_REGEX = /(地下街|エキナカ|駅構内|駅ナカ|直結|B[1-3]F|地下[1-3]?階|ルミネ|LUMINE|アトレ|atre|シャポー|Shapo|グランスタ|GRANSTA|ヤエチカ|エチカ|Echika|エキュート|ecute|パルコ|PARCO|オーパ|OPA|マルイ|0101|京王モール|サブナード|なんばウォーク|クリスタ長堀|ホワイティ|ディアモール|阪急三番街|ポルタ|ゼスト|アピア|サカエチカ|エスカ|天地下)/i;

export function hasLateNightClosing(openingHours = '') {
  if (!openingHours) return false;
  if (/24小時|24時間|24\/7|翌/.test(openingHours)) return true;
  const endMatches = [...openingHours.matchAll(/[～〜~-]\s*(\d{1,2}):\d{2}/g)];
  return endMatches.some((m) => {
    const h = parseInt(m[1], 10);
    return h >= 23 || h <= 4;
  });
}

export function isLateNightSpot(spot) {
  if (!spot) return false;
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

export function isRainyIndoorSpot(spot) {
  if (!spot) return false;
  const text = `${spot.name || ''} ${spot.nameJa || ''} ${spot.address || ''}`;
  const walk = typeof spot.walkMinutes === 'number' ? spot.walkMinutes : 99;
  return walk <= 3 && INDOOR_DIRECT_REGEX.test(text);
}
