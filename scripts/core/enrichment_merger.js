/**
 * =========================================================================
 * 共用資料補遺合併與營業時間正規化模組 (Enrichment Merger & Hours Normalizer)
 * =========================================================================
 * 供 datagenerate.js 與 sync_to_sheet.js 共用，確保靜態分片與 Google Sheet
 * 寫入之 OpeningHours 與 GooglePlaceId 完全一致：
 *   - 欄位合併優先序：官方來源原值 (official) > 開源 OSM 補遺 (osmCache)
 *   - 嚴格遵守 Google ToS §3.2.3：place_id 獨立儲存，絕不混入第三方座標
 */

import fs from 'fs';
import path from 'path';

export const OSM_CACHE_PATH = path.resolve('src/data/osm_enrichment_cache.json');
export const PLACE_ID_CACHE_PATH = path.resolve('src/data/google_place_ids_cache.json');

const JA_WEEKDAY_MAP = [
  [/\bMo\b/g, '一'],
  [/\bTu\b/g, '二'],
  [/\bWe\b/g, '三'],
  [/\bTh\b/g, '四'],
  [/\bFr\b/g, '五'],
  [/\bSa\b/g, '六'],
  [/\bSu\b/g, '日'],
  [/\bPH\b/g, '國定假日']
];

export function readJsonCacheSafe(filePath, fallback = {}) {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    }
  } catch {
    // ignore corrupt JSON cache
  }
  return fallback;
}

const DAY_ORDER = ['一', '二', '三', '四', '五', '六', '日'];

function formatDayGroup(indices = []) {
  if (indices.length === 7) return '每日';
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  const ranges = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i <= sorted.length; i++) {
    const cur = sorted[i];
    if (cur === prev + 1) {
      prev = cur;
    } else {
      ranges.push(start === prev ? DAY_ORDER[start] : prev === start + 1 ? `${DAY_ORDER[start]}・${DAY_ORDER[prev]}` : `${DAY_ORDER[start]}～${DAY_ORDER[prev]}`);
      start = cur;
      prev = cur;
    }
  }
  return ranges.join('、');
}

function collapsePerDaySchedule(text = '') {
  // Match Schema.org comma-separated weekday entries (both EN abbreviations & normalized ZH days)
  const parts = text
    .split(/\s*(?:;|,(?=\s*(?:Mo|Tu|We|Th|Fr|Sa|Su|[一二三四五六日])\b))\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length < 2) return '';

  const dayToHours = new Map();
  let extraParts = [];

  for (const part of parts) {
    let p = part;
    for (const [re, label] of JA_WEEKDAY_MAP) {
      p = p.replace(re, label);
    }
    const m = p.match(/^([一二三四五六日])\s+(.+)$/);
    if (m) {
      const idx = DAY_ORDER.indexOf(m[1]);
      if (idx !== -1) {
        const hrs = m[2]
          .replace(/(\d{1,2}:\d{2})\s*[-~〜]\s*(\d{1,2}:\d{2})/g, '$1～$2')
          .replace(/\boff\b|\bclosed\b/gi, '公休')
          .trim();
        dayToHours.set(idx, hrs);
        continue;
      }
    }
    extraParts.push(p.replace(/(\d{1,2}:\d{2})\s*[-~〜]\s*(\d{1,2}:\d{2})/g, '$1～$2'));
  }

  if (dayToHours.size < 2) return '';

  // Group days by identical hours string
  const byHours = new Map();
  for (const [idx, hrs] of dayToHours.entries()) {
    if (!byHours.has(hrs)) byHours.set(hrs, []);
    byHours.get(hrs).push(idx);
  }

  // All 7 days identical -> single concise hours string!
  if (dayToHours.size === 7 && byHours.size === 1 && extraParts.length === 0) {
    const [onlyHours] = byHours.keys();
    return /^00:00～24:00$/.test(onlyHours) ? '24小時營業' : onlyHours;
  }

  const orderedGroups = Array.from(byHours.entries())
    .sort((a, b) => Math.min(...a[1]) - Math.min(...b[1]))
    .map(([hrs, idxs]) => `${formatDayGroup(idxs)} ${hrs}`);

  return [...orderedGroups, ...extraParts].join(' / ');
}

/**
 * 將 OSM opening_hours 或常見日文營業時段正規化為簡潔易讀字串
 * @param {string} raw
 * @returns {string}
 */
export function normalizeOpeningHoursText(raw = '') {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[：]/g, ':')
    .replace(/[\u3000\s]+/g, ' ')
    .replace(/^Hours:\s*(?:営業時間:\s*)?/i, '')
    .replace(/\s*(?:[，,]\s*)?(?:地址|電話|郵遞區號|官方|官網|網址|備註)\s*:.*$/, '')
    .replace(/\s*(?:店舗やお食事に関するお問合せ|撮影や取材に関するお問合せ|※店舗の混雑状況|TEL\s*:).*$/i, '')
    .trim();

  if (!text || text === '-' || text === '－' || /^未定|不明$/.test(text)) {
    return '';
  }

  if (/^(24\/7|24時間営業|24時間|24小時)$/i.test(text)) {
    return '24小時營業';
  }

  const collapsed = collapsePerDaySchedule(text);
  if (collapsed) {
    return collapsed.slice(0, 220).trim();
  }

  // Convert OSM syntax e.g. "Mo-Fr 11:00-14:30, 17:30-22:00; Sa,Su 11:00-22:00; PH off"
  if (/^(?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b|24\/7)/i.test(text)) {
    const segments = text
      .split(/\s*;\s*/)
      .map((seg) => seg.trim())
      .filter(Boolean);

    const formattedSegments = segments.map((seg) => {
      if (/^Mo-Su\s+(.+)$/i.test(seg)) {
        const hours = seg.replace(/^Mo-Su\s+/i, '').trim();
        return /^00:00[-～~]24:00$/.test(hours) ? '24小時營業' : hours.replace(/-/g, '～');
      }
      let s = seg;
      for (const [re, label] of JA_WEEKDAY_MAP) {
        s = s.replace(re, label);
      }
      s = s
        .replace(/([一二三四五六日])-([一二三四五六日])/g, '$1～$2')
        .replace(/(\d{1,2}:\d{2})-(\d{1,2}:\d{2})/g, '$1～$2')
        .replace(/\boff\b/gi, '公休')
        .replace(/\bclosed\b/gi, '公休');
      return s;
    });

    text = formattedSegments.join(' / ');
  } else {
    text = text
      .replace(/(\d{1,2}:\d{2})\s*[-~〜]\s*(\d{1,2}:\d{2})/g, '$1～$2')
      .replace(/24時間営業|24時間/g, '24小時營業');
  }

  return text.slice(0, 220).trim();
}

/**
 * 由既有 notes / tags 萃取出真實寫入備註之營業時間（僅擷取明確時間區段或 24H，絕不臆測）
 * @param {string} notes
 * @param {string|string[]} tags
 * @returns {string}
 */
export function extractHoursFromLegacyNotes(notes = '', tags = []) {
  const noteStr = String(notes || '');
  const m = noteStr.match(/營業時間[：:]\s*([^。;\n]+?)(?=\s*[，,]\s*(?:地址|電話|郵遞區號|官方|官網|路線|網址|交通|備註)|[。;\n]|$)/);
  if (m && m[1]) {
    const candidate = m[1].trim();
    if (!/以門市公告為準|請參考官網|依現場/.test(candidate)) {
      const normalized = normalizeOpeningHoursText(candidate);
      if (normalized) return normalized;
    }
  }
  const tagText = Array.isArray(tags) ? tags.join(' ') : String(tags || '');
  if (/24小時營業|24時間|24\/7/.test(`${noteStr} ${tagText}`)) {
    return '24小時營業';
  }
  return '';
}

/**
 * 檢查兩者店名正規化後是否具備比對一致性（防止同棟大樓誤配鄰居資料）
 * @param {string} spotName
 * @param {string} candidateName
 * @returns {boolean}
 */
export function isStoreNameCompatible(spotName = '', candidateName = '') {
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/\([^)]*\)|（[^）]*）/g, ' ')
      .replace(/[０-９ａ-ｚＡ-Ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/[\u3000\s・･\-－_'"「」『』.,/]/g, '')
      .replace(/(株式会社|店舗|支店|本店|店)$/g, '');

  const a = norm(spotName);
  const b = norm(candidateName);
  if (!a || !b || a.length < 2 || b.length < 2) return false;
  if (a === b) return true;
  if (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))) return true;

  // Bigram overlap for Japanese shop names with minor suffix variance
  const bigrams = (str) => {
    const set = new Set();
    for (let i = 0; i < str.length - 1; i++) {
      set.add(str.slice(i, i + 2));
    }
    return set;
  };
  const ba = bigrams(a);
  const bb = bigrams(b);
  if (ba.size === 0 || bb.size === 0) return false;
  let intersect = 0;
  for (const g of ba) {
    if (bb.has(g)) intersect++;
  }
  const dice = (2 * intersect) / (ba.size + bb.size);
  return dice >= 0.45;
}

/**
 * 合併單筆地標與 OSM / Google Place ID 快取
 * @param {object} spot
 * @param {object} osmCache
 * @param {object} placeIdCache
 * @returns {object}
 */
export function mergeSpotEnrichments(spot, osmCache = {}, placeIdCache = {}) {
  if (!spot || typeof spot !== 'object') return spot;
  const id = String(spot.id || spot.ID || '');
  const osm = id ? osmCache[id] : null;
  const pidEntry = id ? placeIdCache[id] : null;

  const existingHours = normalizeOpeningHoursText(
    spot.openingHours || spot.OpeningHours || spot.hours || ''
  );
  const osmHours = osm && !osm.failed && osm.openingHours
    ? normalizeOpeningHoursText(osm.openingHours)
    : '';
  const openingHours = existingHours || osmHours || '';

  const existingPhone = String(spot.phone || spot.Phone || '').trim();
  const osmPhone = osm && !osm.failed && osm.phone ? String(osm.phone).trim() : '';
  const phone = existingPhone || osmPhone || '';

  const existingPlaceId = String(spot.googlePlaceId || spot.GooglePlaceId || '').trim();
  const cachedPlaceId =
    pidEntry && !pidEntry.failed && typeof pidEntry.placeId === 'string'
      ? pidEntry.placeId.trim()
      : '';
  const googlePlaceId = existingPlaceId || cachedPlaceId || '';

  return {
    ...spot,
    phone,
    openingHours,
    googlePlaceId
  };
}
