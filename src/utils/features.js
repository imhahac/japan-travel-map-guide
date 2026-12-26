/**
 * Phase 4 & v0.6: 脈絡化旅途實用標籤快篩（嚴格依官方/現有資料萃取，不臆測不造假）
 */
import { matchTaxFreeBrandRule } from '../constants/taxFreeGuide.js';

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
  zero_tax_fee: {
    id: 'zero_tax_fee',
    label: '💎 0%免手續費退稅',
    shortLabel: '0%退稅費',
    regex: /0%手續費退稅|0%免手續費/i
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
  sauna: {
    id: 'sauna',
    label: '🧖 三溫暖',
    shortLabel: '三溫暖',
    regex: /三溫暖|サウナ/i
  },
  late_night_ramen: {
    id: 'late_night_ramen',
    label: '🍜 免費宵夜拉麵',
    shortLabel: '免費宵夜',
    regex: /夜鳴きそば/i
  },
  welcome_bar: {
    id: 'welcome_bar',
    label: '🍷 Welcome Bar',
    shortLabel: 'Welcome Bar',
    regex: /Welcome\s*Bar/i
  },
  tatami: {
    id: 'tatami',
    label: '🌿 榻榻米和風',
    shortLabel: '榻榻米',
    regex: /榻榻米|畳/i
  },
  atm: {
    id: 'atm',
    label: '🏧 ATM 提款',
    shortLabel: 'ATM',
    regex: /\bATM\b|Seven\s*Bank/i
  },
  online_booking: {
    id: 'online_booking',
    label: '📅 可線上訂位',
    shortLabel: '可線上訂位',
    regex: /可線上訂位|オンライン予約|Online Booking/i
  }
};

export const CONTEXTUAL_FEATURES_BY_CATEGORY = {
  '飯店': ['free_breakfast', 'public_bath', 'sauna', 'late_night_ramen', 'welcome_bar', 'tatami', 'parking'],
  '購物藥妝': ['tax_free', 'zero_tax_fee', '24h', 'parking'],
  '美食餐廳': ['24h'],
  '米其林餐廳': ['online_booking'],
  '便利商店': ['24h', 'atm']
};

export function extractSpotFeatures(spot, { forceRecompute = false } = {}) {
  if (!spot) return [];
  if (!forceRecompute && Array.isArray(spot.features)) return spot.features;

  const tagsStr = Array.isArray(spot.tags) ? spot.tags.join(' ') : String(spot.tags || '');
  const hoursStr = String(spot.openingHours || '');
  const cleanNotes = String(spot.notes || '').replace(
    /(?:無|非|未提供|不提供|不適用|沒有)[^\n，。；、]{0,8}(?:免[稅税]|退[稅税]|停車場|駐車場|大浴場|三溫暖|免費早餐|無料朝食|朝食無料)|無退[稅税]/gi,
    ''
  );
  const text = `${spot.name || ''} ${tagsStr} ${hoursStr} ${cleanNotes}`;
  const tagsAndName = `${spot.name || ''} ${tagsStr}`;
  const found = [];

  for (const [id, def] of Object.entries(TRAVEL_FEATURES)) {
    if (def.regex.test(text)) {
      found.push(id);
    }
  }

  // 依據新制退稅規則補齊 0% 免手續費門市特徵（限定 購物藥妝，且對 selected_stores 僅於 tags/name 明確標註免稅門市才打標）
  if (spot.category === '購物藥妝') {
    const rule = matchTaxFreeBrandRule(spot);
    if (rule) {
      const hasExplicitTaxFreeTag = TRAVEL_FEATURES.tax_free.regex.test(tagsAndName);
      if (rule.taxFreeScope === 'all_stores' && !found.includes('tax_free')) {
        found.push('tax_free');
      }
      const isEligibleZeroStore =
        rule.zeroFeeEligible &&
        (rule.taxFreeScope === 'all_stores' || hasExplicitTaxFreeTag);
      if (isEligibleZeroStore && !found.includes('zero_tax_fee')) {
        found.push('zero_tax_fee');
      }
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

const JP_DAY_CHARS = ['日', '月', '火', '水', '木', '金', '土'];
const ZH_DAY_LIST = ['日', '一', '二', '三', '四', '五', '六'];

// 2025-2027 日本國民の祝日・振替休日清單（YYYY-MM-DD JST）
export const JP_NATIONAL_HOLIDAYS = new Set([
  // 2025
  '2025-01-01', '2025-01-13', '2025-02-11', '2025-02-23', '2025-02-24', '2025-03-20',
  '2025-04-29', '2025-05-03', '2025-05-04', '2025-05-05', '2025-05-06', '2025-07-21',
  '2025-08-11', '2025-09-15', '2025-09-23', '2025-10-13', '2025-11-03', '2025-11-23', '2025-11-24',
  // 2026
  '2026-01-01', '2026-01-12', '2026-02-11', '2026-02-23', '2026-03-20', '2026-04-29',
  '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06', '2026-07-20', '2026-08-11',
  '2026-09-21', '2026-09-22', '2026-09-23', '2026-10-12', '2026-11-03', '2026-11-23',
  // 2027
  '2027-01-01', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-21', '2027-03-22',
  '2027-04-29', '2027-05-03', '2027-05-04', '2027-05-05', '2027-07-19', '2027-08-11',
  '2027-09-20', '2027-09-23', '2027-10-11', '2027-11-03', '2027-11-23'
]);

const HARD_AMBIGUOUS_REGEX = /(施設に準|館內施設|休館|休業いたします|臨時休業|売り切れ|售完|以門市|以現場|未定|check[- ]?in|check[- ]?out|チェックイン|チェックアウト|入住|退房)/i;
const IRREGULAR_HOLIDAY_NOTE_REGEX = /(不定休|※)/;
export const CLOSING_SOON_WINDOW_MINS = 30;

function parseTimeToMins(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h < 0 || h > 29 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function getJapanClockInfo(nowDate = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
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
    const dateKey = `${map.year}-${map.month}-${map.day}`;
    return {
      dayIndex,
      dayZh: ZH_DAY_LIST[dayIndex],
      dayJa: JP_DAY_CHARS[dayIndex],
      isHoliday: JP_NATIONAL_HOLIDAYS.has(dateKey),
      dateKey,
      minutes: h * 60 + m
    };
  } catch {
    return { dayIndex: 1, dayZh: '一', dayJa: '月', isHoliday: false, dateKey: '', minutes: 12 * 60 };
  }
}

function normalizeDayToken(ch) {
  const zhOrder = ['一', '二', '三', '四', '五', '六', '日'];
  const jaOrder = ['月', '火', '水', '木', '金', '土', '日'];
  const zi = zhOrder.indexOf(ch);
  if (zi !== -1) return zi;
  return jaOrder.indexOf(ch);
}

export function matchesDaySpec(dayPrefix, dayIndex, isHoliday = false) {
  if (!dayPrefix) return true;
  if (/每日|年中無休|全日|Mo-Su/i.test(dayPrefix)) return true;
  if (isHoliday && /祝休|祝公休|祝除|除祝/.test(dayPrefix)) return false;
  if (isHoliday && /祝日|祭日|祝/.test(dayPrefix)) return true;
  if (/平日/.test(dayPrefix)) return !isHoliday && dayIndex >= 1 && dayIndex <= 5;
  if (/週末|六日|六・日|土日/.test(dayPrefix)) {
    return dayIndex === 0 || dayIndex === 6 || (isHoliday && /祝/.test(dayPrefix));
  }

  const monBased = dayIndex === 0 ? 6 : dayIndex - 1; // 0=月/一 .. 6=日
  const rangeMatch = dayPrefix.match(/([一二三四五六日月火水木金土])\s*[～〜~-]\s*([一二三四五六日月火水木金土])/);
  if (rangeMatch) {
    const s = normalizeDayToken(rangeMatch[1]);
    const e = normalizeDayToken(rangeMatch[2]);
    if (s !== -1 && e !== -1) {
      return s <= e ? (monBased >= s && monBased <= e) : (monBased >= s || monBased <= e);
    }
  }
  const zhOrder = ['一', '二', '三', '四', '五', '六', '日'];
  const jaOrder = ['月', '火', '水', '木', '金', '土', '日'];
  return dayPrefix.includes(zhOrder[monBased]) || dayPrefix.includes(jaOrder[monBased]);
}

export function extractSpansWithLastOrder(body) {
  const spans = [];
  // Match time spans plus optional immediate (L.O. HH:MM) / ラストオーダー HH:MM tail before next span
  const spanRegex = /(\d{1,2}:\d{2})\s*[～〜~-]\s*(翌)?(\d{1,2}:\d{2})(?:\s*[（(]?\s*(?:L\.?O\.?|ラストオーダー)\s*[:：]?\s*(翌)?(\d{1,2}:\d{2})\s*[）)]?)?/gi;
  for (const m of body.matchAll(spanRegex)) {
    const start = parseTimeToMins(m[1]);
    let end = parseTimeToMins(m[3]);
    if (start === null || end === null) continue;
    if (m[2] || end <= start) end += 24 * 60;

    let loMins = null;
    if (m[5]) {
      const parsedLo = parseTimeToMins(m[5]);
      if (parsedLo !== null) {
        loMins = m[4] || parsedLo < start ? parsedLo + 24 * 60 : parsedLo;
        // Clamp implausible L.O. outside the span
        if (loMins < start || loMins > end) loMins = null;
      }
    }
    spans.push({ start, end, loMins, loText: m[5] || '' });
  }
  return spans;
}

/**
 * 保守型日本時間 (JST) 營業狀態推算（零 API 費用）
 * - 支援 2025-2027 日本國定假日 (祝日)、日文星期範圍 (月～金/土日祝) 與逐時段 L.O. (中休み)
 * - 回傳 status: 'open_24h' | 'open' | 'closing_soon' | 'closed' | 'unknown'
 */
export function evaluateJapanOpenStatus(openingHours = '', nowDate = new Date()) {
  const raw = String(openingHours || '').trim();
  if (!raw) return { status: 'unknown', label: '' };

  if (/24小時營業|24時間|24\/7/.test(raw) && !HARD_AMBIGUOUS_REGEX.test(raw)) {
    return { status: 'open_24h', label: '24H 營業中' };
  }

  if (HARD_AMBIGUOUS_REGEX.test(raw)) {
    return { status: 'unknown', label: '' };
  }

  // Standalone "不定休" or purely non-timed strings have no spans -> handled cleanly below
  const hasIrregularNote = IRREGULAR_HOLIDAY_NOTE_REGEX.test(raw);
  const clock = getJapanClockInfo(nowDate);
  const segments = raw.split(/\s*[/／]\s*/).map((s) => s.trim()).filter(Boolean);
  let matchedAnySchedule = false;
  let hasExplicitDaySchedule = false;
  let isClosedToday = false;
  const prevDayIndex = (clock.dayIndex + 6) % 7;
  let matchedOpenResult = null;
  let prevDayOvernightResult = null;

  for (const seg of segments) {
    const fixedHolidayMatch = seg.match(/(?:定休日|公休|休診)[:：]?\s*([^0-9/／(（]+)/);
    if (fixedHolidayMatch && !/\d{1,2}:\d{2}/.test(seg)) {
      if (matchesDaySpec(fixedHolidayMatch[1].trim(), clock.dayIndex, clock.isHoliday)) {
        isClosedToday = true;
      }
      continue;
    }

    const dayPrefixMatch = seg.match(
      /^(?:[一二三四五六日月火水木金土祝祭・,、～〜~\-\s]|平日|週末假日|週末|國定假日|祝日|年中無休|[（(][^）)]*[一二三四五六日月火水木金土祝祭平日週末][^）)]*[）)])+(?=\s|\d|$)/
    );
    const dayPrefix = dayPrefixMatch ? dayPrefixMatch[0].trim() : '';
    const rawBody = dayPrefix ? seg.slice(dayPrefixMatch[0].length).trim() : seg;
    // Strip non-day leading parenthetical note such as (季節限定) before parsing spans
    const body = rawBody.replace(/^[（(][^）)]*[）)]\s*/, '');
    if (dayPrefix && /\d{1,2}:\d{2}/.test(body)) {
      hasExplicitDaySchedule = true;
    }

    const matchesToday = matchesDaySpec(dayPrefix, clock.dayIndex, clock.isHoliday);
    const matchesYesterday = Boolean(dayPrefix) && clock.minutes < 6 * 60 && matchesDaySpec(dayPrefix, prevDayIndex, false);
    if (!matchesToday && !matchesYesterday) continue;
    if (matchesToday) matchedAnySchedule = true;

    if (matchesToday && /公休|休み|定休日|closed/i.test(body) && !/\d{1,2}:\d{2}/.test(body)) {
      isClosedToday = true;
      continue;
    }

    const spans = extractSpansWithLastOrder(body);
    for (const span of spans) {
      const effectiveClose = span.loMins ?? span.end;
      const checkMinute = (min) => {
        if (min < span.start || min >= span.end) return null;
        if (min >= effectiveClose - CLOSING_SOON_WINDOW_MINS) {
          return {
            status: 'closing_soon',
            label: span.loText ? `⚠️ 即將 L.O. ${span.loText}` : '⚠️ 即將打烊/中休',
            hasIrregularNote,
            lastOrderText: span.loText || ''
          };
        }
        return {
          status: 'open',
          label: hasIrregularNote ? '營業中 (先確認公休)' : '營業中 (JST)',
          hasIrregularNote,
          lastOrderText: span.loText || ''
        };
      };

      if (matchesToday && !matchedOpenResult) {
        matchedOpenResult = checkMinute(clock.minutes);
      }
      if (matchesToday && !matchedOpenResult && span.end > 24 * 60) {
        matchedOpenResult = checkMinute(clock.minutes + 24 * 60);
      }
      if (matchesYesterday && !prevDayOvernightResult && span.end > 24 * 60) {
        prevDayOvernightResult = checkMinute(clock.minutes + 24 * 60);
      }
    }
  }

  // 若為凌晨跨夜時段（如週六 01:00 仍處於週五 22:00～翌03:00 營業中），優先回報營業中
  if (prevDayOvernightResult) {
    return prevDayOvernightResult;
  }
  if (isClosedToday) {
    return { status: 'closed', label: '今日公休 (JST)', hasIrregularNote };
  }
  if (matchedOpenResult) {
    return matchedOpenResult;
  }
  if ((matchedAnySchedule || hasExplicitDaySchedule) && /\d{1,2}:\d{2}/.test(raw)) {
    return {
      status: 'closed',
      label: hasExplicitDaySchedule && !matchedAnySchedule ? '今日非營業日 (JST)' : '非營業時段 (JST)',
      hasIrregularNote
    };
  }
  return { status: 'unknown', label: '' };
}
