/**
 * Collections v2 狀態與本地持久化模組：
 * - Constants & Sanitizers (`__proto__`/XSS/長度防衛)
 * - localStorage 讀取/儲存/毀損備份、V1 遷移
 * - 分組、標籤、行程排程、打卡與手動私房點 CRUD
 * - JSON 匯出與安全合併匯入
 */

import { ALL_SHARD_IDS, getShardIdForSpot } from './shards.js';
import { normalizePrefecture, normalizeRegion } from './search.js';
import { cleanReferenceUrl } from './sanitize.js';
import { normalizeTaxReceiptRecord } from './taxReceiptsStorage.js';

export const COLLECTIONS_STORAGE_KEY = 'japan_guide_collections_v2';
export const LEGACY_FAVORITES_KEY = 'japan_guide_favorites_v1';

export const MAX_GROUPS = 20;
export const MAX_GROUP_NAME_LEN = 30;
export const MAX_NOTE_LEN = 200;
export const MAX_SHARED_SPOTS = 100;
export const MAX_SHARED_CUSTOM_SPOTS = 20;
export const MAX_CUSTOM_NAME_LEN = 40;
export const MAX_CUSTOM_ADDR_LEN = 80;
export const MAX_CUSTOM_URL_LEN = 300;
export const MAX_QR_URL_LENGTH = 900;
export const MAX_SCHEDULE_DAY = 14;
export const SCHEDULE_SLOTS = ['morning', 'lunch', 'afternoon', 'dinner', 'night'];
export const SCHEDULE_SLOT_LABELS = {
  morning: '上午',
  lunch: '午餐',
  afternoon: '下午',
  dinner: '晚餐',
  night: '宵夜'
};

export const VALID_SHARD_SET = new Set(ALL_SHARD_IDS);

const VALID_SCHEDULE_SLOTS = new Set(SCHEDULE_SLOTS);
const SCHEDULE_SLOT_TEST_MINUTES = {
  morning: 10 * 60,
  lunch: 12 * 60 + 30,
  afternoon: 15 * 60,
  dinner: 19 * 60,
  night: 22 * 60 + 30
};

export const RESERVED_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isSafeRecordId(raw, maxLen = 80) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed.length > 0 && trimmed.length <= maxLen && !RESERVED_OBJECT_KEYS.has(trimmed);
}

export function sanitizeShortText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      out += raw[i];
    }
  }
  return out.trim().slice(0, maxLen);
}

export function sanitizeScheduleEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rawDay = Number(raw.day);
  const day = Number.isInteger(rawDay) && rawDay >= 1 && rawDay <= MAX_SCHEDULE_DAY ? rawDay : null;
  const slot = typeof raw.slot === 'string' && VALID_SCHEDULE_SLOTS.has(raw.slot) ? raw.slot : '';
  if (!day && !slot) return null;
  return { day, slot };
}

export function sanitizeScheduleMap(rawSchedule, allowedSpotIds = null) {
  const out = {};
  if (!rawSchedule || typeof rawSchedule !== 'object') return out;
  for (const [id, entry] of Object.entries(rawSchedule)) {
    if (!isSafeRecordId(id)) continue;
    if (allowedSpotIds && !allowedSpotIds.has(id)) continue;
    const clean = sanitizeScheduleEntry(entry);
    if (clean) out[id] = clean;
  }
  return out;
}

export function sanitizeCustomSpotRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lat = Number(raw.lat);
  const lng = Number(raw.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < 24 || lat > 46 || lng < 122 || lng > 146.5) {
    return null;
  }
  const id = sanitizeShortText(raw.id, 80);
  const name = sanitizeShortText(raw.name, MAX_CUSTOM_NAME_LEN);
  if (!id || RESERVED_OBJECT_KEYS.has(id) || !name) return null;
  const address = sanitizeShortText(raw.address || '', MAX_CUSTOM_ADDR_LEN);
  const roundedLat = Number(lat.toFixed(5));
  const roundedLng = Number(lng.toFixed(5));
  const prefecture = normalizePrefecture(raw.prefecture || '', address, name, roundedLat, roundedLng);
  const region = normalizeRegion(raw.region || '', prefecture);
  return {
    id,
    name,
    nameJa: name,
    category: '自訂私房點',
    subcategory: '自訂點',
    brand: '自訂私房點',
    prefecture,
    region,
    shard: getShardIdForSpot({ prefecture, region }),
    address: address || prefecture,
    lat: roundedLat,
    lng: roundedLng,
    nearestStation: '',
    walkMinutes: null,
    tags: ['自訂私房點'],
    referenceUrl: cleanReferenceUrl(raw.referenceUrl || '', MAX_CUSTOM_URL_LEN),
    isCustom: true
  };
}

export function getAllSavedSpotIds(state) {
  const set = new Set();
  if (!state?.groups) return set;
  for (const g of state.groups) {
    for (const id of g.spotIds || []) {
      set.add(id);
    }
  }
  return set;
}

function gcCustomSpots(state) {
  const existing = state.customSpots || {};
  const referenced = getAllSavedSpotIds(state);
  const nextCustom = {};
  for (const [id, spot] of Object.entries(existing)) {
    if (referenced.has(id)) {
      nextCustom[id] = spot;
    }
  }
  return { ...state, customSpots: nextCustom };
}

function createDefaultState(initialIds = []) {
  const cleanIds = [...new Set(initialIds.filter((id) => typeof id === 'string' && id.trim().length > 0))].slice(0, 500);
  return {
    version: 2,
    activeGroupId: 'default',
    customSpots: {},
    visitedIds: [],
    groups: [
      {
        id: 'default',
        name: '我的收藏',
        spotIds: cleanIds,
        notes: {},
        schedule: {},
        createdAt: new Date().toISOString()
      }
    ]
  };
}

export function saveCollectionsState(state) {
  try {
    localStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(state));
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: err?.name || 'StorageError' };
  }
}

export function loadCollectionsState() {
  try {
    const rawV2 = localStorage.getItem(COLLECTIONS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && Array.isArray(parsed.groups) && parsed.groups.length > 0) {
        const validGroups = parsed.groups.filter((g) => g && typeof g === 'object' && !Array.isArray(g));
        if (validGroups.length > 0) {
          const sanitizedGroups = validGroups
            .slice(0, MAX_GROUPS)
            .map((g, idx) => {
              const spotIds = Array.isArray(g.spotIds)
                ? [...new Set(g.spotIds.filter((id) => isSafeRecordId(id)))]
                : [];
              const cleanNotes = {};
              if (g.notes && typeof g.notes === 'object') {
                for (const id of spotIds) {
                  const n = sanitizeShortText(g.notes[id], MAX_NOTE_LEN);
                  if (n) cleanNotes[id] = n;
                }
              }
              return {
                id: typeof g.id === 'string' && g.id.trim() && g.id.length <= 80 && !RESERVED_OBJECT_KEYS.has(g.id) ? g.id.trim() : `group-${idx}`,
                name: sanitizeShortText(g.name, MAX_GROUP_NAME_LEN) || '未命名清單',
                spotIds,
                notes: cleanNotes,
                schedule: sanitizeScheduleMap(g.schedule, new Set(spotIds)),
                tripStartDate: typeof g.tripStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g.tripStartDate) ? g.tripStartDate : '',
                createdAt: g.createdAt || new Date().toISOString()
              };
            });
          const activeValid = sanitizedGroups.some((g) => g.id === parsed.activeGroupId);
          const sanitizedCustom = {};
          if (parsed.customSpots && typeof parsed.customSpots === 'object') {
            for (const [cid, cSpot] of Object.entries(parsed.customSpots)) {
              if (!isSafeRecordId(cid) || !cSpot || typeof cSpot !== 'object') continue;
              const clean = sanitizeCustomSpotRecord({ ...cSpot, id: cid });
              if (clean) sanitizedCustom[clean.id] = clean;
            }
          }
          return gcCustomSpots({
            version: 2,
            activeGroupId: activeValid ? parsed.activeGroupId : sanitizedGroups[0].id,
            customSpots: sanitizedCustom,
            visitedIds: Array.isArray(parsed.visitedIds)
              ? [...new Set(parsed.visitedIds.filter((id) => isSafeRecordId(id)))]
              : [],
            groups: sanitizedGroups
          });
        }
      }
    }

    const rawV1 = localStorage.getItem(LEGACY_FAVORITES_KEY);
    if (rawV1) {
      const legacyIds = JSON.parse(rawV1);
      if (Array.isArray(legacyIds)) {
        const migrated = createDefaultState(legacyIds.filter((id) => isSafeRecordId(id)));
        saveCollectionsState(migrated);
        return migrated;
      }
    }
  } catch {
    try {
      const corruptRaw = localStorage.getItem(COLLECTIONS_STORAGE_KEY);
      if (corruptRaw) {
        localStorage.setItem(`${COLLECTIONS_STORAGE_KEY}_corrupt_backup`, corruptRaw);
      }
    } catch {
      // Ignore storage failures
    }
  }
  return createDefaultState([]);
}

export function createGroup(state, rawName) {
  const name = sanitizeShortText(rawName, MAX_GROUP_NAME_LEN);
  if (!name || state.groups.length >= MAX_GROUPS) return state;
  const id = `grp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const newGroup = {
    id,
    name,
    spotIds: [],
    notes: {},
    schedule: {},
    createdAt: new Date().toISOString()
  };
  return {
    ...state,
    activeGroupId: id,
    groups: [...state.groups, newGroup]
  };
}

export function renameGroup(state, groupId, rawName) {
  const name = sanitizeShortText(rawName, MAX_GROUP_NAME_LEN);
  if (!name) return state;
  return {
    ...state,
    groups: state.groups.map((g) => (g.id === groupId ? { ...g, name } : g))
  };
}

export function deleteGroup(state, groupId) {
  if (state.groups.length <= 1) return state;
  const remaining = state.groups.filter((g) => g.id !== groupId);
  const nextActive = state.activeGroupId === groupId ? remaining[0].id : state.activeGroupId;
  return gcCustomSpots({
    ...state,
    activeGroupId: nextActive,
    groups: remaining
  });
}

export function toggleSpotInGroup(state, groupId, spotId, customSpotData = null) {
  if (!spotId) return state;
  const nextGroups = state.groups.map((g) => {
    if (g.id !== groupId) return g;
    const exists = g.spotIds.includes(spotId);
    if (exists) {
      const nextNotes = { ...(g.notes || {}) };
      delete nextNotes[spotId];
      const nextSchedule = { ...(g.schedule || {}) };
      delete nextSchedule[spotId];
      return {
        ...g,
        spotIds: g.spotIds.filter((id) => id !== spotId),
        notes: nextNotes,
        schedule: nextSchedule
      };
    }
    return {
      ...g,
      spotIds: [spotId, ...g.spotIds]
    };
  });

  const nextCustomSpots = { ...(state.customSpots || {}) };
  if (customSpotData && (customSpotData.isCustom || customSpotData.isExternal)) {
    const clean = sanitizeCustomSpotRecord({ ...customSpotData, id: spotId });
    if (clean) {
      nextCustomSpots[clean.id] = clean;
    }
  }

  return gcCustomSpots({
    ...state,
    customSpots: nextCustomSpots,
    groups: nextGroups
  });
}

export function batchAddSpotsToGroup(state, groupId, spots = []) {
  if (!state?.groups?.length || !Array.isArray(spots) || spots.length === 0) {
    return { state, addedCount: 0 };
  }
  const targetGroup = state.groups.find((g) => g.id === groupId) || state.groups[0];
  if (!targetGroup) return { state, addedCount: 0 };

  const existingSet = new Set(targetGroup.spotIds || []);
  const toAdd = [];
  const nextCustomSpots = { ...(state.customSpots || {}) };

  for (const spot of spots) {
    const spotId = spot?.id;
    if (!isSafeRecordId(spotId) || existingSet.has(spotId)) continue;
    existingSet.add(spotId);
    toAdd.push(spotId);
    if (spot.isCustom || spot.isExternal) {
      const clean = sanitizeCustomSpotRecord({ ...spot, id: spotId });
      if (clean) nextCustomSpots[clean.id] = clean;
    }
  }

  if (toAdd.length === 0) {
    return { state, addedCount: 0 };
  }

  const nextGroups = state.groups.map((g) =>
    g.id === targetGroup.id ? { ...g, spotIds: [...(g.spotIds || []), ...toAdd] } : g
  );

  return {
    state: gcCustomSpots({
      ...state,
      customSpots: nextCustomSpots,
      groups: nextGroups
    }),
    addedCount: toAdd.length
  };
}

export function setSpotNoteInGroup(state, groupId, spotId, rawNote) {
  const note = sanitizeShortText(rawNote, MAX_NOTE_LEN);
  return {
    ...state,
    groups: state.groups.map((g) => {
      if (g.id !== groupId) return g;
      const nextNotes = { ...(g.notes || {}) };
      if (!note) {
        delete nextNotes[spotId];
      } else {
        nextNotes[spotId] = note;
      }
      return { ...g, notes: nextNotes };
    })
  };
}

export function setSpotScheduleInGroup(state, groupId, spotId, slotInput) {
  if (!spotId) return state;
  const clean = sanitizeScheduleEntry(slotInput);
  return {
    ...state,
    groups: state.groups.map((g) => {
      if (g.id !== groupId) return g;
      const nextSchedule = { ...(g.schedule || {}) };
      if (!clean) {
        delete nextSchedule[spotId];
      } else {
        nextSchedule[spotId] = clean;
      }
      return { ...g, schedule: nextSchedule };
    })
  };
}

export function checkScheduleConflict(spot, scheduleEntry) {
  if (!spot || !scheduleEntry?.slot || !spot.openingHours) return null;
  const targetMins = SCHEDULE_SLOT_TEST_MINUTES[scheduleEntry.slot];
  if (typeof targetMins !== 'number') return null;

  const raw = String(spot.openingHours).trim();
  if (!raw || /24小時|24時間|24\/7/.test(raw)) return null;
  if (/[※註注]|不定休|賣完|售完/i.test(raw)) return null;

  // 先剝除括號內之 L.O. / ラストオーダー 備註，避免無法檢測主營業時間衝突
  const cleanedHours = raw.replace(/[（(]?\s*(?:L\.?O\.?|ラストオーダー)[^）),，/／]*[）)]?/gi, '');
  const rangeMatches = [...cleanedHours.matchAll(/(\d{1,2}):(\d{2})\s*[～〜~-]\s*(\d{1,2}):(\d{2})/g)];
  if (rangeMatches.length === 0) return null;

  const isInsideAny = rangeMatches.some((m) => {
    const startMins = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    let endMins = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
    if (startMins > 24 * 60 || endMins > 30 * 60) return true;
    if (endMins <= startMins) endMins += 24 * 60;
    const probe = targetMins < startMins && endMins > 24 * 60 ? targetMins + 24 * 60 : targetMins;
    return probe >= startMins && probe < endMins;
  });

  if (isInsideAny) return null;
  const slotName = SCHEDULE_SLOT_LABELS[scheduleEntry.slot] || scheduleEntry.slot;
  return `${slotName}時段可能與營業時間（${raw}）衝突`;
}

export function setCustomSpotUrl(state, spotId, rawUrl) {
  const existing = state?.customSpots?.[spotId];
  if (!existing) return state;

  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const cleaned = trimmed ? cleanReferenceUrl(trimmed, MAX_CUSTOM_URL_LEN) : '';
  if (trimmed && !cleaned) return state;

  return {
    ...state,
    customSpots: {
      ...state.customSpots,
      [spotId]: {
        ...existing,
        referenceUrl: cleaned
      }
    }
  };
}

export function reorderSpotInGroup(state, groupId, spotId, direction) {
  if (!groupId || !spotId || (direction !== -1 && direction !== 1)) return state;
  return {
    ...state,
    groups: state.groups.map((g) => {
      if (g.id !== groupId) return g;
      const idx = g.spotIds.indexOf(spotId);
      if (idx === -1) return g;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= g.spotIds.length) return g;
      const nextIds = [...g.spotIds];
      const [moved] = nextIds.splice(idx, 1);
      nextIds.splice(targetIdx, 0, moved);
      return { ...g, spotIds: nextIds };
    })
  };
}

export function addManualPinToGroup(state, groupId, pinInput) {
  if (!pinInput || typeof pinInput.lat !== 'number' || typeof pinInput.lng !== 'number') {
    return { state, spot: null };
  }
  const lat = Number(pinInput.lat);
  const lng = Number(pinInput.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < 24 || lat > 46 || lng < 122 || lng > 146.5) {
    return { state, spot: null };
  }

  const targetGroupId = groupId || state.activeGroupId || state.groups[0]?.id;
  if (!state.groups.some((g) => g.id === targetGroupId)) {
    return { state, spot: null };
  }
  const id = `custom-pin-${Math.round(lat * 10000)}-${Math.round(lng * 10000)}-${Date.now().toString(36).slice(-4)}`;
  const cleanSpot = sanitizeCustomSpotRecord({
    id,
    name: pinInput.name,
    lat,
    lng,
    address: pinInput.address || '',
    referenceUrl: pinInput.referenceUrl || ''
  });
  if (!cleanSpot) return { state, spot: null };

  let next = toggleSpotInGroup(state, targetGroupId, cleanSpot.id, cleanSpot);
  if (pinInput.note) {
    next = setSpotNoteInGroup(next, targetGroupId, cleanSpot.id, pinInput.note);
  }
  return {
    state: next,
    spot: next.customSpots[cleanSpot.id] || cleanSpot
  };
}

export function exportCollectionsJson(state, extra = {}) {
  const payload = {
    app: 'japan-travel-map-guide',
    version: 3,
    exportedAt: new Date().toISOString(),
    customSpots: state.customSpots || {},
    visitedIds: state.visitedIds || [],
    groups: state.groups.map((g) => ({
      name: g.name,
      spotIds: g.spotIds,
      notes: g.notes || {},
      schedule: g.schedule || {}
    }))
  };
  if (Array.isArray(extra?.taxReceipts)) {
    payload.taxReceipts = extra.taxReceipts;
  }
  return JSON.stringify(payload, null, 2);
}

export function mergeImportedCollectionsJson(currentState, rawJsonText) {
  if (!rawJsonText || typeof rawJsonText !== 'string' || rawJsonText.length > 500000) {
    throw new Error('匯入檔案過大或格式無效');
  }
  const parsed = JSON.parse(rawJsonText);
  if (!parsed || !Array.isArray(parsed.groups) || parsed.groups.length === 0) {
    throw new Error('JSON 缺少有效的 groups 陣列');
  }

  const nextGroups = [...currentState.groups];
  const nextCustomSpots = { ...(currentState.customSpots || {}) };
  if (parsed.customSpots && typeof parsed.customSpots === 'object') {
    for (const [cid, cSpot] of Object.entries(parsed.customSpots)) {
      if (!isSafeRecordId(cid) || !cSpot || typeof cSpot !== 'object') continue;
      const clean = sanitizeCustomSpotRecord({ ...cSpot, id: cid });
      if (clean) nextCustomSpots[clean.id] = clean;
    }
  }

  let importedGroupCount = 0;

  for (const rawGroup of parsed.groups.slice(0, MAX_GROUPS)) {
    if (!rawGroup || typeof rawGroup !== 'object' || !Array.isArray(rawGroup.spotIds)) continue;
    const name = sanitizeShortText(rawGroup.name, MAX_GROUP_NAME_LEN) || '匯入清單';
    const spotIds = [...new Set(rawGroup.spotIds.filter((id) => isSafeRecordId(id)))].slice(0, 500);
    const notes = {};
    if (rawGroup.notes && typeof rawGroup.notes === 'object') {
      for (const id of spotIds) {
        if (!Object.prototype.hasOwnProperty.call(rawGroup.notes, id)) continue;
        const clean = sanitizeShortText(rawGroup.notes[id], MAX_NOTE_LEN);
        if (clean) notes[id] = clean;
      }
    }

    const schedule = sanitizeScheduleMap(rawGroup.schedule, new Set(spotIds));

    const existingIdx = nextGroups.findIndex((g) => g.name === name);
    if (existingIdx >= 0) {
      const existing = nextGroups[existingIdx];
      nextGroups[existingIdx] = {
        ...existing,
        spotIds: [...new Set([...existing.spotIds, ...spotIds])].slice(0, 500),
        notes: { ...notes, ...(existing.notes || {}) },
        schedule: { ...schedule, ...(existing.schedule || {}) }
      };
      importedGroupCount++;
    } else {
      if (nextGroups.length >= MAX_GROUPS) continue;
      nextGroups.push({
        id: `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        spotIds,
        notes,
        schedule,
        createdAt: new Date().toISOString()
      });
      importedGroupCount++;
    }
  }

  if (importedGroupCount === 0) {
    throw new Error('沒有可匯入的有效群組資料');
  }

  const mergedVisited = [
    ...new Set([
      ...(Array.isArray(currentState.visitedIds) ? currentState.visitedIds : []),
      ...(Array.isArray(parsed.visitedIds) ? parsed.visitedIds.filter((id) => isSafeRecordId(id)) : [])
    ])
  ];

  const importedTaxReceipts = Array.isArray(parsed.taxReceipts)
    ? parsed.taxReceipts.map(normalizeTaxReceiptRecord).filter(Boolean).slice(0, 200)
    : [];

  return {
    state: gcCustomSpots({
      ...currentState,
      customSpots: nextCustomSpots,
      visitedIds: mergedVisited,
      groups: nextGroups
    }),
    importedGroupCount,
    importedTaxReceipts
  };
}

export function toggleVisitedSpot(state, spotId) {
  if (!isSafeRecordId(spotId)) return state;
  const current = Array.isArray(state.visitedIds) ? state.visitedIds : [];
  const exists = current.includes(spotId);
  return {
    ...state,
    visitedIds: exists ? current.filter((id) => id !== spotId) : [...current, spotId]
  };
}

export function setGroupTripStartDate(state, groupId, rawDate = '') {
  const clean = typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())
    ? rawDate.trim()
    : '';
  return {
    ...state,
    groups: state.groups.map((g) => (g.id === groupId ? { ...g, tripStartDate: clean } : g))
  };
}
