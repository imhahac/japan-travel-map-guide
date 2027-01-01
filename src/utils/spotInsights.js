/**
 * 座標信心度、即將打烊警示、與台日雙語餐飲規則標籤（純函式模組）
 */

import { evaluateJapanOpenStatus, getJapanClockInfo } from './features.js';

export function getCoordConfidenceMeta(spot) {
  if (!spot || spot.isExternal) return null;
  const prec = String(spot.coordPrecision || '').toLowerCase();
  const src = String(spot.coordSource || '').toLowerCase();

  if (prec === 'building' || src === 'official_api' || src === 'osm_node' || src === 'gsi_building') {
    return {
      level: 'high',
      label: '精準建物級',
      title: `座標來源：${spot.coordSource || 'official'}（已核驗建物／門牌位置）`
    };
  }
  if (prec === 'block' || src === 'gsi_block' || src === 'geocoded_verified' || src === 'official_or_gsi') {
    return {
      level: 'medium',
      label: '街區級座標',
      title: `座標來源：${spot.coordSource || 'gsi_block'}（已核驗街廓番地）`
    };
  }
  return {
    level: 'low',
    label: '約略位置・建議核對地址',
    title: '座標為早期或僅町丁目層級定位，導航請以日文地址與店名核對'
  };
}

/**
 * 解析今日打烊時間，若目前營業中且距離打烊 <= thresholdMinutes 分鐘，回傳警示物件
 */
export function getClosingSoonAlert(openingHours, nowDate = new Date(), thresholdMinutes = 45) {
  const status = evaluateJapanOpenStatus(openingHours, nowDate);
  if (status.status !== 'open' && status.status !== 'closing_soon') return null;
  if (!openingHours || /24時間|24\s*小時|24h/i.test(openingHours)) return null;

  const text = String(openingHours)
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[：]/g, ':')
    .replace(/[～〜~－−–—-]/g, '-');

  const matches = [...text.matchAll(/(\d{1,2}):(\d{2})\s*-\s*(?:L\.?O\.?\s*)?(\d{1,2}):(\d{2})/gi)];
  if (matches.length === 0) return null;

  const clock = getJapanClockInfo(nowDate);
  const nowMin = clock.minutes;

  let soonest = null;
  for (const m of matches) {
    const startMin = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    let endMin = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
    if (endMin <= startMin) endMin += 1440; // 跨午夜
    let current = nowMin;
    if (current < startMin && endMin > 1440) current += 1440;
    if (current >= startMin && current < endMin) {
      const remain = endMin - current;
      if (remain > 0 && remain <= thresholdMinutes && (soonest === null || remain < soonest)) {
        soonest = remain;
      }
    }
  }

  if (soonest === null) return null;
  return {
    minutesRemaining: soonest,
    label: `剩約 ${soonest} 分鐘打烊`
  };
}

/**
 * 萃取 Tabelog / 米其林 / 餐廳之台日雙語實戰規則標籤
 */
export function extractDiningNuanceTags(spot) {
  if (!spot) return [];
  const isDining = ['美食餐廳', '米其林餐廳', 'Tabelog名店'].includes(spot.category);
  if (!isDining) return [];

  const haystack = [
    spot.notes || '',
    spot.openingHours || '',
    Array.isArray(spot.tags) ? spot.tags.join(' ') : String(spot.tags || '')
  ].join(' ');

  const rules = [];
  if (/予約|預約|完全予約制|訂位/.test(haystack)) {
    rules.push({ id: 'reserve', label: /完全予約/.test(haystack) ? '完全預約制' : '建議事前預約' });
  }
  if (/現金のみ|僅收現金|現金だけ|不可刷卡/.test(haystack)) {
    rules.push({ id: 'cash', label: '僅收現金提醒' });
  }
  if (/お通し|チャージ|サービス料|席料|服務費/.test(haystack)) {
    rules.push({ id: 'charge', label: '含席料／服務費' });
  }
  if (/禁煙|禁菸/.test(haystack)) {
    rules.push({ id: 'nonsmoking', label: '全席禁菸' });
  }
  if (/行列|排隊|整理券|記名/.test(haystack)) {
    rules.push({ id: 'queue', label: '人氣需排隊／領券' });
  }
  if (/テイクアウト|外帶/.test(haystack)) {
    rules.push({ id: 'takeout', label: '可外帶' });
  }
  if (/不定休/.test(haystack)) {
    rules.push({ id: 'irregular', label: '不定休（行前核對）' });
  }
  return rules;
}
