/**
 * 智慧行程健檢引擎（重用 features.js 祝日與星期解析）
 * - 有填寫 tripStartDate (YYYY-MM-DD) 時：精準檢查 Day N 對應之「星期公休」與 2025–2027 日本祝日
 * - 未填寫 tripStartDate 時：保守提示「填寫出發日可檢查星期公休」，絕不造假紅燈
 * - 偵測折返繞路（對比現有順序 vs 貪婪最近鄰優化可省下公尺數）與總步行估算
 */

import { calculateDistance } from './geo.js';
import { JP_NATIONAL_HOLIDAYS, matchesDaySpec, evaluateJapanOpenStatus } from './features.js';

function getDateForTripDay(tripStartDate, dayNumber) {
  if (!tripStartDate || !/^\d{4}-\d{2}-\d{2}$/.test(tripStartDate)) return null;
  const [y, m, d] = tripStartDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + (Number(dayNumber) - 1)));
  if (Number.isNaN(dt.getTime())) return null;
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const dateKey = `${yyyy}-${mm}-${dd}`;
  return {
    dateKey,
    dayIndex: dt.getUTCDay(), // 0=Sun..6=Sat
    isHoliday: JP_NATIONAL_HOLIDAYS.has(dateKey)
  };
}

function totalPathDistance(list) {
  let sum = 0;
  for (let i = 0; i < list.length - 1; i++) {
    sum += calculateDistance(list[i].lat, list[i].lng, list[i + 1].lat, list[i + 1].lng);
  }
  return sum;
}

function greedyOptimizedDistance(list) {
  if (list.length <= 2) return totalPathDistance(list);
  const remaining = list.slice(1);
  const ordered = [list[0]];
  let cur = list[0];
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = calculateDistance(cur.lat, cur.lng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    cur = remaining.splice(bestIdx, 1)[0];
    ordered.push(cur);
  }
  return totalPathDistance(ordered);
}

/**
 * 評估某個收藏群組（或指定天數）的行程健康度
 */
export function evaluateItineraryHealth(group, spotsById, targetDay = 'all') {
  if (!group || !Array.isArray(group.spotIds) || group.spotIds.length === 0) {
    return {
      totalDistanceMeters: 0,
      walkMinutesEstimate: 0,
      transitLegs: 0,
      savedByOptimizeMeters: 0,
      hasTripStartDate: false,
      warnings: [],
      unknownHoursCount: 0
    };
  }

  const tripStartDate = group.tripStartDate || '';
  const hasTripStartDate = /^\d{4}-\d{2}-\d{2}$/.test(tripStartDate);
  const sched = group.schedule || {};

  const orderedSpots = group.spotIds
    .filter((id) => {
      if (targetDay === 'all') return true;
      const d = sched[id]?.day || null;
      if (targetDay === 'unscheduled') return !d;
      return d === Number(targetDay);
    })
    .map((id) => (spotsById?.get ? spotsById.get(id) : spotsById?.[id]))
    .filter((s) => s && typeof s.lat === 'number' && typeof s.lng === 'number');

  const totalDistanceMeters = Math.round(totalPathDistance(orderedSpots));
  const optimizedMeters = Math.round(greedyOptimizedDistance(orderedSpots));
  const savedByOptimizeMeters = orderedSpots.length >= 3
    ? Math.max(0, totalDistanceMeters - optimizedMeters)
    : 0;

  let transitLegs = 0;
  for (let i = 0; i < orderedSpots.length - 1; i++) {
    if (calculateDistance(orderedSpots[i].lat, orderedSpots[i].lng, orderedSpots[i + 1].lat, orderedSpots[i + 1].lng) >= 1200) {
      transitLegs += 1;
    }
  }
  const walkMinutesEstimate = Math.max(0, Math.round((totalDistanceMeters * 1.25) / 80));

  const warnings = [];
  let unknownHoursCount = 0;

  for (const spot of orderedSpots) {
    const hours = String(spot.openingHours || '').trim();
    if (!hours) {
      unknownHoursCount += 1;
      continue;
    }
    const dayNum = sched[spot.id]?.day;
    const slot = sched[spot.id]?.slot;
    let dateInfo = null;

    // 1. 有填出發日期 + 有排程 Day N -> 精準星期公休 / 祝日檢查
    if (hasTripStartDate && dayNum) {
      dateInfo = getDateForTripDay(tripStartDate, dayNum);
      if (dateInfo) {
        const fixedHolidayMatch = hours.match(/(?:定休日|公休|休診)[:：]?\s*([^0-9/／(（]+)/);
        if (fixedHolidayMatch && matchesDaySpec(fixedHolidayMatch[1].trim(), dateInfo.dayIndex, dateInfo.isHoliday)) {
          warnings.push({
            spotId: spot.id,
            spotName: spot.name,
            type: 'holiday_conflict',
            message: `Day ${dayNum}（${dateInfo.dateKey}${dateInfo.isHoliday ? ' 日本祝日' : ''}）可能撞上公休日（${fixedHolidayMatch[0].trim()}）`
          });
          continue;
        }
      }
    }

    // 2. 明確時段衝突檢查（例：早餐時段排了 17:00 才開的居酒屋；對齊 SCHEDULE_SLOTS 'night'）
    if (slot === 'morning' || slot === 'night') {
      const baseDate = dateInfo?.dateKey || '2026-12-23';
      const probeIso = slot === 'morning' ? `${baseDate}T00:00:00Z` : `${baseDate}T14:30:00Z`; // 09:00 JST / 23:30 JST
      const st = evaluateJapanOpenStatus(hours, new Date(probeIso));
      if (st.status === 'closed') {
        warnings.push({
          spotId: spot.id,
          spotName: spot.name,
          type: 'slot_closed',
          message: slot === 'morning' ? '「早上」時段可能尚未營業' : '「晚上／深夜」時段可能已打烊'
        });
      }
    }
  }

  return {
    totalDistanceMeters,
    walkMinutesEstimate,
    transitLegs,
    savedByOptimizeMeters,
    hasTripStartDate,
    warnings,
    unknownHoursCount
  };
}
