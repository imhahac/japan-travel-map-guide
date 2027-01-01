/**
 * 座標信心度、即將打烊警示、與台日雙語餐飲規則標籤（純函式模組）
 * 與 src/utils/features.js 單一時間真實來源對齊（CLOSING_SOON_WINDOW_MINS = 30）。
 */

import { evaluateJapanOpenStatus, getJapanClockInfo } from './features.js';

const CLOSING_SOON_DEFAULT_MINS = 30;

export function getCoordConfidenceMeta(spot) {
  if (!spot || spot.isExternal || spot.isCustom) return null;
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

const WEEKDAY_ORDER = ['日', '一', '二', '三', '四', '五', '六'];

function pickTodayHoursSegment(rawHours, clock) {
  const parts = String(rawHours || '').split(/\s*[/／]\s*/);
  if (parts.length <= 1) return String(rawHours || '');
  const dayChar = clock.dayZh;
  const dayIdx = WEEKDAY_ORDER.indexOf(dayChar);

  for (const part of parts) {
    const labelMatch = part.match(/^([一二三四五六日,、～〜~－−\-・\s]|國定假日|祝)+/);
    if (!labelMatch) continue;
    const spec = labelMatch[0];
    if (clock.isHoliday && /國定假日|祝/.test(spec)) return part;
    if (spec.includes(dayChar)) return part;
    const rangeM = spec.match(/([一二三四五六日])\s*[～〜~－−-]\s*([一二三四五六日])/);
    if (rangeM && dayIdx >= 0) {
      const a = WEEKDAY_ORDER.indexOf(rangeM[1]);
      const b = WEEKDAY_ORDER.indexOf(rangeM[2]);
      if (a >= 0 && b >= 0) {
        const hit = a <= b ? (dayIdx >= a && dayIdx <= b) : (dayIdx >= a || dayIdx <= b);
        if (hit) return part;
      }
    }
  }
  return String(rawHours || '');
}

/**
 * 解析今日打烊時間，若目前處於營業／即將打烊狀態且距離打烊 <= thresholdMinutes 分鐘，回傳警示物件
 */
export function getClosingSoonAlert(openingHours, nowDate = new Date(), thresholdMinutes = CLOSING_SOON_DEFAULT_MINS) {
  const status = evaluateJapanOpenStatus(openingHours, nowDate);
  if (status.status !== 'open' && status.status !== 'closing_soon') return null;
  if (!openingHours || /24時間|24\s*小時|24h/i.test(openingHours)) return null;

  const clock = getJapanClockInfo(nowDate);
  const seg = pickTodayHoursSegment(openingHours, clock);

  const text = String(seg || '')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[：]/g, ':')
    .replace(/(\d{1,2})\s*時\s*(\d{1,2})?\s*分?/g, (_, h, m) => `${h}:${m ? m.padStart(2, '0') : '00'}`)
    .replace(/[～〜~－−–—-]/g, '-');

  // 支援一般 HH:MM-HH:MM 與跨夜 翌HH:MM、L.O. HH:MM
  const matches = [...text.matchAll(/(\d{1,2}:\d{2})\s*-\s*(L\.?O\.?\s*)?(翌\s*)?(\d{1,2}:\d{2})/gi)];
  if (matches.length === 0) return null;

  const toMin = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };

  const nowMin = clock.minutes;
  let soonest = null;
  for (const m of matches) {
    const startMin = toMin(m[1]);
    let endMin = toMin(m[4]);
    if (m[3] || endMin <= startMin) endMin += 1440;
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
 * 萃取 Tabelog / 米其林 / 餐廳之台日雙語實戰規則標籤（含否定詞防護）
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
  if (/完全予約/.test(haystack)) {
    rules.push({ id: 'reserve', label: '完全預約制' });
  } else if (/(?:予約|預約|訂位)/.test(haystack.replace(/予約(?:不要|不可|なし|ＮＧ|NG)|預約(?:不需|不可|免)|免預約|不接受預約/g, ''))) {
    rules.push({ id: 'reserve', label: '建議事前預約' });
  }

  if (/(?:現金のみ|僅收現金|現金だけ|不可刷卡)/.test(haystack.replace(/現金のみでは(?:ありませ|な)/g, ''))) {
    rules.push({ id: 'cash', label: '僅收現金提醒' });
  }

  const chargeText = haystack.replace(/(?:お通し|チャージ|サービス料|席料)(?:なし|不要|無料|0円|無)/g, '');
  if (/お通し|チャージ|サービス料|席料|服務費/.test(chargeText)) {
    rules.push({ id: 'charge', label: '含席料／服務費' });
  }

  if (/全席禁煙|全席禁菸/.test(haystack) || (/(?:禁煙|禁菸)/.test(haystack) && !/(?:分煙|一部禁煙|喫煙可|喫煙席)/.test(haystack))) {
    rules.push({ id: 'nonsmoking', label: '全席禁菸' });
  }

  if (/行列|排隊|整理券|記名/.test(haystack)) {
    rules.push({ id: 'queue', label: '人氣需排隊／領券' });
  }

  if (/(?:テイクアウト|外帶)/.test(haystack.replace(/(?:テイクアウト|外帶)(?:不可|なし|NG|ＮＧ|非対応)/g, ''))) {
    rules.push({ id: 'takeout', label: '可外帶' });
  }

  if (/不定休/.test(haystack)) {
    rules.push({ id: 'irregular', label: '不定休（行前核對）' });
  }
  return rules;
}
