/**
 * Phase 3: 分組口袋名單 (Collections v2)、壓縮分享連結 (#share=) 與 JSON 匯出/匯入引擎
 * - 100% 純前端零帳號
 * - 向下相容自動遷移 japan_guide_favorites_v1
 * - 嚴格限制欄位長度與筆數上限，防禦外部惡意連結 / XSS / DoS
 */

import { ALL_SHARD_IDS, getShardIdForSpot } from './shards.js';
import { normalizePrefecture, normalizeRegion } from './search.js';
import { cleanReferenceUrl, escapeHtml } from './sanitize.js';
import { calculateDistance } from './geo.js';

export const COLLECTIONS_STORAGE_KEY = 'japan_guide_collections_v2';
export const LEGACY_FAVORITES_KEY = 'japan_guide_favorites_v1';

export const MAX_GROUPS = 20;
export const MAX_GROUP_NAME_LEN = 30;
export const MAX_NOTE_LEN = 80;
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

const VALID_SCHEDULE_SLOTS = new Set(SCHEDULE_SLOTS);
const SCHEDULE_SLOT_TEST_MINUTES = {
  morning: 10 * 60,
  lunch: 12 * 60 + 30,
  afternoon: 15 * 60,
  dinner: 19 * 60,
  night: 22 * 60 + 30
};

function sanitizeScheduleEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rawDay = Number(raw.day);
  const day = Number.isInteger(rawDay) && rawDay >= 1 && rawDay <= MAX_SCHEDULE_DAY ? rawDay : null;
  const slot = typeof raw.slot === 'string' && VALID_SCHEDULE_SLOTS.has(raw.slot) ? raw.slot : '';
  if (!day && !slot) return null;
  return { day, slot };
}

function sanitizeScheduleMap(rawSchedule, allowedSpotIds = null) {
  const out = {};
  if (!rawSchedule || typeof rawSchedule !== 'object') return out;
  for (const [id, entry] of Object.entries(rawSchedule)) {
    if (allowedSpotIds && !allowedSpotIds.has(id)) continue;
    const clean = sanitizeScheduleEntry(entry);
    if (clean) out[id] = clean;
  }
  return out;
}

const VALID_SHARD_SET = new Set(ALL_SHARD_IDS);

function sanitizeShortText(raw, maxLen) {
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

function sanitizeCustomSpotRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lat = Number(raw.lat);
  const lng = Number(raw.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < 24 || lat > 46 || lng < 122 || lng > 146) {
    return null;
  }
  const id = sanitizeShortText(raw.id, 80);
  const name = sanitizeShortText(raw.name, MAX_CUSTOM_NAME_LEN);
  if (!id || !name) return null;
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

export function loadCollectionsState() {
  try {
    const rawV2 = localStorage.getItem(COLLECTIONS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && Array.isArray(parsed.groups) && parsed.groups.length > 0) {
        const sanitizedGroups = parsed.groups
          .slice(0, MAX_GROUPS)
          .map((g, idx) => {
            const spotIds = Array.isArray(g.spotIds)
              ? [...new Set(g.spotIds.filter((id) => typeof id === 'string' && id.length > 0))]
              : [];
            const cleanNotes = {};
            if (g.notes && typeof g.notes === 'object') {
              for (const id of spotIds) {
                const n = sanitizeShortText(g.notes[id], MAX_NOTE_LEN);
                if (n) cleanNotes[id] = n;
              }
            }
            return {
              id: typeof g.id === 'string' && g.id ? g.id : `group-${idx}`,
              name: sanitizeShortText(g.name, MAX_GROUP_NAME_LEN) || '未命名清單',
              spotIds,
              notes: cleanNotes,
              schedule: sanitizeScheduleMap(g.schedule, new Set(spotIds)),
              createdAt: g.createdAt || new Date().toISOString()
            };
          });
        const activeValid = sanitizedGroups.some((g) => g.id === parsed.activeGroupId);
        const sanitizedCustom = {};
        if (parsed.customSpots && typeof parsed.customSpots === 'object') {
          for (const [cid, cSpot] of Object.entries(parsed.customSpots)) {
            const clean = sanitizeCustomSpotRecord({ ...cSpot, id: cid });
            if (clean) sanitizedCustom[clean.id] = clean;
          }
        }
        return gcCustomSpots({
          version: 2,
          activeGroupId: activeValid ? parsed.activeGroupId : sanitizedGroups[0].id,
          customSpots: sanitizedCustom,
          visitedIds: Array.isArray(parsed.visitedIds)
            ? [...new Set(parsed.visitedIds.filter((id) => typeof id === 'string' && id.length > 0))]
            : [],
          groups: sanitizedGroups
        });
      }
    }

    // Auto-migrate from legacy japan_guide_favorites_v1
    const rawV1 = localStorage.getItem(LEGACY_FAVORITES_KEY);
    if (rawV1) {
      const legacyIds = JSON.parse(rawV1);
      if (Array.isArray(legacyIds)) {
        const migrated = createDefaultState(legacyIds);
        saveCollectionsState(migrated);
        return migrated;
      }
    }
  } catch {
    // Fallback to clean default
  }
  return createDefaultState([]);
}

export function saveCollectionsState(state) {
  try {
    localStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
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

/**
 * 設定或清除景點在分組內的行程排程（Day 1~14 / 時段）
 */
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

/**
 * 保守比對「排定時段」是否與店家已知明確營業時間明顯衝突（避免誤報，有疑慮不亂跳警告）
 */
export function checkScheduleConflict(spot, scheduleEntry) {
  if (!spot || !scheduleEntry?.slot || !spot.openingHours) return null;
  const targetMins = SCHEDULE_SLOT_TEST_MINUTES[scheduleEntry.slot];
  if (typeof targetMins !== 'number') return null;

  const raw = String(spot.openingHours).trim();
  if (!raw || /24小時|24時間|24\/7/.test(raw)) return null;
  // 含例外條款或複雜混雜敘述則不誤判
  if (/[※註注]|不定休|賣完|售完|L\.?O\.?/i.test(raw)) return null;

  const rangeMatches = [...raw.matchAll(/(\d{1,2}):(\d{2})\s*[～~-]\s*(\d{1,2}):(\d{2})/g)];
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

/**
 * 設定或清除已儲存自訂私房點之參考網址（支援 Tabelog / IG / 官網等安全 HTTPS 連結）
 */
export function setCustomSpotUrl(state, spotId, rawUrl) {
  const existing = state?.customSpots?.[spotId];
  if (!existing) return state;

  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const cleaned = trimmed ? cleanReferenceUrl(trimmed, MAX_CUSTOM_URL_LEN) : '';
  // 若使用者輸入非空但無效之網址，維持原值不寫入不安全內容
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

/**
 * v0.4.0: 調整分組內景點順序（direction: -1 上移 / +1 下移）
 */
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

/**
 * v0.4.0: 於地圖手動插針建立自訂私房點並寫入指定分組（含備註與參考網址）
 */
export function addManualPinToGroup(state, groupId, pinInput) {
  if (!pinInput || typeof pinInput.lat !== 'number' || typeof pinInput.lng !== 'number') {
    return state;
  }
  const lat = Number(pinInput.lat);
  const lng = Number(pinInput.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < 24 || lat > 46 || lng < 122 || lng > 146) {
    return state;
  }

  const targetGroupId = groupId || state.activeGroupId || state.groups[0]?.id;
  if (!state.groups.some((g) => g.id === targetGroupId)) {
    return state;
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
  if (!cleanSpot) return state;

  let next = toggleSpotInGroup(state, targetGroupId, cleanSpot.id, cleanSpot);
  if (pinInput.note) {
    next = setSpotNoteInGroup(next, targetGroupId, cleanSpot.id, pinInput.note);
  }
  return {
    state: next,
    spot: next.customSpots[cleanSpot.id] || cleanSpot
  };
}

// ── Base64URL + Native CompressionStream Helpers ──

function uint8ToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8(str) {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressBytes(inputBytes) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(inputBytes);
    writer.close();
    const res = new Response(cs.readable);
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

const MAX_DECOMPRESSED_BYTES = 128 * 1024;

async function decompressBytes(compressedBytes) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressedBytes);
    writer.close();
    const reader = ds.readable.getReader();
    const chunks = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_DECOMPRESSED_BYTES) {
          await reader.cancel();
          return null;
        }
        chunks.push(value);
      }
    }
    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  } catch {
    return null;
  }
}

/**
 * 將單一分組清單編碼為分享 Token（支援 deflate-raw 壓縮、跨分片代碼與最多 20 個自訂私房點）
 */
export async function encodeSharedCollection(group, shardIds = [], customSpotsMap = {}) {
  if (!group || !Array.isArray(group.spotIds)) return '';
  const spotIds = [...new Set(group.spotIds)].slice(0, MAX_SHARED_SPOTS);
  const cleanNotes = {};
  if (group.notes && typeof group.notes === 'object') {
    for (const id of spotIds) {
      const n = sanitizeShortText(group.notes[id], MAX_NOTE_LEN);
      if (n) cleanNotes[id] = n;
    }
  }
  const cleanShards = [...new Set(shardIds)].filter((s) => VALID_SHARD_SET.has(s));

  const customTuples = [];
  if (customSpotsMap && typeof customSpotsMap === 'object') {
    for (const id of spotIds) {
      if (customTuples.length >= MAX_SHARED_CUSTOM_SPOTS) break;
      const cSpot = sanitizeCustomSpotRecord(customSpotsMap[id]);
      if (cSpot) {
        const tuple = [cSpot.id, cSpot.name, cSpot.lat, cSpot.lng, cSpot.address];
        if (cSpot.referenceUrl) {
          tuple.push(cSpot.referenceUrl);
        }
        customTuples.push(tuple);
      }
    }
  }

  const payload = {
    v: 3,
    n: sanitizeShortText(group.name, MAX_GROUP_NAME_LEN) || '分享行程',
    i: spotIds,
    s: cleanShards
  };
  if (Object.keys(cleanNotes).length > 0) {
    payload.m = cleanNotes;
  }
  if (customTuples.length > 0) {
    payload.c = customTuples;
  }

  const rawBytes = new TextEncoder().encode(JSON.stringify(payload));
  const compressed = await compressBytes(rawBytes);
  if (compressed && compressed.length < rawBytes.length) {
    return `z.${uint8ToBase64Url(compressed)}`;
  }
  return `p.${uint8ToBase64Url(rawBytes)}`;
}

/**
 * 安全解碼並驗證 #share= Token（含自訂私房點座標驗證、長度截斷與筆數上限）
 */
export async function decodeSharedCollection(token) {
  if (!token || typeof token !== 'string' || token.length > 16000) return null;
  try {
    let jsonText = '';
    if (token.startsWith('z.')) {
      const compressed = base64UrlToUint8(token.slice(2));
      const decompressed = await decompressBytes(compressed);
      if (!decompressed) return null;
      jsonText = new TextDecoder().decode(decompressed);
    } else if (token.startsWith('p.')) {
      const raw = base64UrlToUint8(token.slice(2));
      jsonText = new TextDecoder().decode(raw);
    } else {
      return null;
    }

    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.i)) {
      return null;
    }

    const spotIds = [...new Set(parsed.i.filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 80))]
      .slice(0, MAX_SHARED_SPOTS);
    if (spotIds.length === 0) return null;

    const notes = {};
    if (parsed.m && typeof parsed.m === 'object') {
      for (const id of spotIds) {
        const clean = sanitizeShortText(parsed.m[id], MAX_NOTE_LEN);
        if (clean) notes[id] = clean;
      }
    }

    const shards = Array.isArray(parsed.s)
      ? [...new Set(parsed.s.filter((s) => VALID_SHARD_SET.has(s)))]
      : [];

    const customSpots = {};
    if (Array.isArray(parsed.c)) {
      for (const tuple of parsed.c.slice(0, MAX_SHARED_CUSTOM_SPOTS)) {
        if (!Array.isArray(tuple) || tuple.length < 4) continue;
        const clean = sanitizeCustomSpotRecord({
          id: tuple[0],
          name: tuple[1],
          lat: tuple[2],
          lng: tuple[3],
          address: tuple[4] || '',
          referenceUrl: tuple[5] || ''
        });
        if (clean) {
          customSpots[clean.id] = clean;
        }
      }
    }

    return {
      name: sanitizeShortText(parsed.n, MAX_GROUP_NAME_LEN) || '旅伴分享清單',
      spotIds,
      notes,
      shards,
      customSpots
    };
  } catch {
    return null;
  }
}

export function exportCollectionsJson(state) {
  return JSON.stringify(
    {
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
    },
    null,
    2
  );
}

/**
 * 安全驗證並匯入 JSON 備份檔（合併分組與自訂私房點，不覆蓋原有資料）
 */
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
      const clean = sanitizeCustomSpotRecord({ ...cSpot, id: cid });
      if (clean) nextCustomSpots[clean.id] = clean;
    }
  }

  let importedGroupCount = 0;

  for (const rawGroup of parsed.groups) {
    if (!rawGroup || !Array.isArray(rawGroup.spotIds)) continue;
    const name = sanitizeShortText(rawGroup.name, MAX_GROUP_NAME_LEN) || '匯入清單';
    const spotIds = [...new Set(rawGroup.spotIds.filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 80))]
      .slice(0, 500);
    const notes = {};
    if (rawGroup.notes && typeof rawGroup.notes === 'object') {
      for (const id of spotIds) {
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
        spotIds: [...new Set([...existing.spotIds, ...spotIds])],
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
      ...(Array.isArray(parsed.visitedIds) ? parsed.visitedIds.filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 80) : [])
    ])
  ];

  return {
    state: gcCustomSpots({
      ...currentState,
      customSpots: nextCustomSpots,
      visitedIds: mergedVisited,
      groups: nextGroups
    }),
    importedGroupCount
  };
}

export function toggleVisitedSpot(state, spotId) {
  if (!spotId || typeof spotId !== 'string') return state;
  const current = Array.isArray(state.visitedIds) ? state.visitedIds : [];
  const exists = current.includes(spotId);
  return {
    ...state,
    visitedIds: exists ? current.filter((id) => id !== spotId) : [...current, spotId]
  };
}

/**
 * 路線模式一鍵順路排序 (Nearest-Neighbor)
 */
export function optimizeGroupRouteOrder(state, groupId, spotsById, startPoint = null) {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group || group.spotIds.length <= 2) return state;

  const remaining = [];
  const unresolved = [];
  for (const id of group.spotIds) {
    const s = spotsById?.get ? spotsById.get(id) : spotsById?.[id];
    if (s && typeof s.lat === 'number' && typeof s.lng === 'number') {
      remaining.push(s);
    } else {
      unresolved.push(id);
    }
  }
  if (remaining.length <= 2) return state;

  const ordered = [];
  const hasStartPoint = Boolean(startPoint && typeof startPoint.lat === 'number' && typeof startPoint.lng === 'number');
  let cursor = hasStartPoint ? startPoint : remaining.shift();
  if (!hasStartPoint && cursor && cursor.id && !ordered.some((o) => o.id === cursor.id)) {
    ordered.push(cursor);
  }

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = calculateDistance(cursor.lat, cursor.lng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push(next);
    cursor = next;
  }

  const nextSpotIds = [...ordered.map((s) => s.id), ...unresolved];
  return {
    ...state,
    groups: state.groups.map((g) => (g.id === groupId ? { ...g, spotIds: nextSpotIds } : g))
  };
}

function neutralizeCsvCell(val) {
  const str = String(val ?? '');
  let idx = 0;
  while (idx < str.length && str.charCodeAt(idx) <= 32) {
    idx += 1;
  }
  const firstNonCtrl = str[idx] || '';
  const safe = firstNonCtrl && '=+-@'.includes(firstNonCtrl) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportGroupToCsv(group, spotsById) {
  if (!group) return '';
  const headers = ['順序', '天數', '時段', '名稱', '日文店名', '分類', '品牌', '都道府縣', '最近車站', '步行分鐘', '地址', '緯度', '經度', '個人備註'];
  const rows = [headers.map(neutralizeCsvCell).join(',')];

  group.spotIds.forEach((id, idx) => {
    const s = spotsById?.get ? spotsById.get(id) : spotsById?.[id];
    if (!s) return;
    const note = group.notes?.[id] || '';
    const sched = group.schedule?.[id] || {};
    rows.push(
      [
        idx + 1,
        sched.day ? `Day ${sched.day}` : '',
        sched.slot ? (SCHEDULE_SLOT_LABELS[sched.slot] || sched.slot) : '',
        s.name || '',
        s.nameJa || '',
        s.category || '',
        s.brand || '',
        s.prefecture || '',
        s.nearestStation || '',
        s.walkMinutes ?? '',
        s.address || '',
        s.lat ?? '',
        s.lng ?? '',
        note
      ].map(neutralizeCsvCell).join(',')
    );
  });

  return `\uFEFF${rows.join('\n')}`;
}

export function exportGroupToKml(group, spotsById) {
  if (!group) return '';
  const docName = escapeHtml(group.name || '日本導覽收藏清單');
  const placemarks = [];

  group.spotIds.forEach((id, idx) => {
    const s = spotsById?.get ? spotsById.get(id) : spotsById?.[id];
    if (!s || typeof s.lat !== 'number' || typeof s.lng !== 'number') return;
    const note = group.notes?.[id] || '';
    const descParts = [s.brand || s.category, s.address, s.nearestStation ? `${s.nearestStation} (步行約 ${s.walkMinutes ?? '-'} 分)` : '', note]
      .filter(Boolean)
      .join(' | ');
    placemarks.push(
      `    <Placemark>\n` +
      `      <name>${escapeHtml(`${idx + 1}. ${s.name}`)}</name>\n` +
      `      <description>${escapeHtml(descParts)}</description>\n` +
      `      <Point><coordinates>${s.lng},${s.lat},0</coordinates></Point>\n` +
      `    </Placemark>`
    );
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n    <name>${docName}</name>\n${placemarks.join('\n')}\n  </Document>\n</kml>`;
}
