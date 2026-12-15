/**
 * Phase 4: 脈絡化旅途實用標籤快篩（嚴格依官方/現有資料萃取，不臆測不造假）
 */

export const TRAVEL_FEATURES = {
  free_breakfast: {
    id: 'free_breakfast',
    label: '🍳 免費早餐',
    shortLabel: '免費早餐',
    regex: /免費早餐|無料朝食|朝食無料/i
  },
  public_bath: {
    id: 'public_bath',
    label: '♨️ 大浴場',
    shortLabel: '大浴場',
    regex: /大浴場/i
  },
  tax_free: {
    id: 'tax_free',
    label: '🛂 免稅 (Tax-Free)',
    shortLabel: '免稅',
    regex: /免稅|免税|Tax[- ]?Free/i
  },
  '24h': {
    id: '24h',
    label: '🕒 24小時營業 (已標記)',
    shortLabel: '24H',
    regex: /24時間|24小時|24H/i
  },
  parking: {
    id: 'parking',
    label: '🅿️ 附停車場',
    shortLabel: '附停車場',
    regex: /停車場|駐車場/i
  },
  online_booking: {
    id: 'online_booking',
    label: '📅 可線上訂位',
    shortLabel: '可線上訂位',
    regex: /可線上訂位|オンライン予約|Online Booking/i
  }
};

export const CONTEXTUAL_FEATURES_BY_CATEGORY = {
  '飯店': ['free_breakfast', 'public_bath', 'parking'],
  '購物藥妝': ['tax_free', '24h', 'parking'],
  '美食餐廳': ['24h'],
  '米其林餐廳': ['online_booking'],
  '便利商店': ['24h']
};

export function extractSpotFeatures(spot) {
  if (!spot) return [];
  if (Array.isArray(spot.features)) return spot.features;

  const tagsStr = Array.isArray(spot.tags) ? spot.tags.join(' ') : String(spot.tags || '');
  const hoursStr = String(spot.openingHours || '');
  const text = `${spot.name || ''} ${tagsStr} ${hoursStr} ${spot.notes || ''}`;
  const found = [];

  for (const [id, def] of Object.entries(TRAVEL_FEATURES)) {
    if (def.regex.test(text)) {
      found.push(id);
    }
  }
  return found;
}

export function getContextualFeatureDefs(category) {
  const ids = CONTEXTUAL_FEATURES_BY_CATEGORY[category] || [];
  return ids.map((id) => TRAVEL_FEATURES[id]).filter(Boolean);
}

export function spotMatchesFeatures(spot, selectedFeatures = []) {
  if (!selectedFeatures || selectedFeatures.length === 0) return true;
  const spotFeats = extractSpotFeatures(spot);
  return selectedFeatures.every((f) => spotFeats.includes(f));
}

const ZH_DAY_LIST = ['日', '一', '二', '三', '四', '五', '六'];
const AMBIGUOUS_HOURS_REGEX = /(※|不定休|施設に準|休館|休業いたします|臨時|予約|売り切れ|售完|以門市|未定|L\.?O\.?|ラストオーダー)/i;

function parseTimeToMins(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h < 0 || h > 29 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function getJapanClockInfo(nowDate = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tokyo',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(nowDate);

    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const dayIndex = dayMap[map.weekday] ?? 1;
    let h = parseInt(map.hour, 10);
    if (h === 24) h = 0;
    const m = parseInt(map.minute, 10);
    return {
      dayIndex,
      dayZh: ZH_DAY_LIST[dayIndex],
      minutes: h * 60 + m
    };
  } catch {
    return { dayIndex: 1, dayZh: '一', minutes: 12 * 60 };
  }
}

function matchesDaySpec(dayPrefix, dayIndex) {
  if (!dayPrefix) return true;
  if (/每日|Mo-Su/i.test(dayPrefix)) return true;
  if (/平日/.test(dayPrefix)) return dayIndex >= 1 && dayIndex <= 5;
  if (/週末|六日|六・日/.test(dayPrefix)) return dayIndex === 0 || dayIndex === 6;

  // Explicit single/range Chinese weekday match (一..日)
  const monBased = dayIndex === 0 ? 6 : dayIndex - 1; // 0=一 .. 6=日
  const order = ['一', '二', '三', '四', '五', '六', '日'];
  const rangeMatch = dayPrefix.match(/([一二三四五六日])\s*[～~-]\s*([一二三四五六日])/);
  if (rangeMatch) {
    const s = order.indexOf(rangeMatch[1]);
    const e = order.indexOf(rangeMatch[2]);
    if (s !== -1 && e !== -1) {
      return s <= e ? (monBased >= s && monBased <= e) : (monBased >= s || monBased <= e);
    }
  }
  return dayPrefix.includes(order[monBased]);
}

/**
 * 三態保守型日本時間 (JST) 營業狀態推算（零 API 費用）
 * - 回傳 'open_24h' | 'open' | 'closed' | 'unknown'
 * - 遇到含特殊備註（※、不定休、設施公告等）保守回傳 'unknown' 避免誤導旅人
 */
export function evaluateJapanOpenStatus(openingHours = '', nowDate = new Date()) {
  const raw = String(openingHours || '').trim();
  if (!raw) return { status: 'unknown', label: '' };

  if (/24小時營業|24時間|24\/7/.test(raw) && !AMBIGUOUS_HOURS_REGEX.test(raw)) {
    return { status: 'open_24h', label: '24H 營業中' };
  }

  if (AMBIGUOUS_HOURS_REGEX.test(raw)) {
    return { status: 'unknown', label: '' };
  }

  const clock = getJapanClockInfo(nowDate);
  const segments = raw.split(/\s*\/\s*/).map((s) => s.trim()).filter(Boolean);
  let matchedAnySchedule = false;
  let isClosedToday = false;

  for (const seg of segments) {
    const dayPrefixMatch = seg.match(/^([一二三四五六日・,、～~-\s]|平日|週末假日|國定假日)+(?=\s)/);
    const dayPrefix = dayPrefixMatch ? dayPrefixMatch[0].trim() : '';
    const body = dayPrefix ? seg.slice(dayPrefixMatch[0].length).trim() : seg;

    if (!matchesDaySpec(dayPrefix, clock.dayIndex)) continue;
    matchedAnySchedule = true;

    if (/公休|休み|定休日|closed/i.test(body)) {
      isClosedToday = true;
      continue;
    }

    const spanMatches = [...body.matchAll(/(\d{1,2}:\d{2})\s*[～~-]\s*(翌)?(\d{1,2}:\d{2})/g)];
    for (const m of spanMatches) {
      const start = parseTimeToMins(m[1]);
      let end = parseTimeToMins(m[3]);
      if (start === null || end === null) continue;
      if (m[2] || end <= start) end += 24 * 60;

      if (clock.minutes >= start && clock.minutes < end) {
        return { status: 'open', label: '營業中 (JST)' };
      }
      // Also check after-midnight continuation from previous day (00:00..05:00)
      if (end > 24 * 60 && clock.minutes + 24 * 60 < end) {
        return { status: 'open', label: '營業中 (JST)' };
      }
    }
  }

  if (matchedAnySchedule || isClosedToday) {
    return { status: 'closed', label: isClosedToday ? '今日公休 (JST)' : '非營業時段 (JST)' };
  }
  return { status: 'unknown', label: '' };
}
