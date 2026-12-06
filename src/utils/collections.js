/**
 * Phase 3: 分組口袋名單 (Collections v2)、壓縮分享連結 (#share=) 與 JSON 匯出/匯入引擎
 * - 100% 純前端零帳號
 * - 向下相容自動遷移 japan_guide_favorites_v1
 * - 嚴格限制欄位長度與筆數上限，防禦外部惡意連結 / XSS / DoS
 */

import { ALL_SHARD_IDS } from './shards.js';

export const COLLECTIONS_STORAGE_KEY = 'japan_guide_collections_v2';
export const LEGACY_FAVORITES_KEY = 'japan_guide_favorites_v1';

export const MAX_GROUPS = 20;
export const MAX_GROUP_NAME_LEN = 30;
export const MAX_NOTE_LEN = 80;
export const MAX_SHARED_SPOTS = 100;
export const MAX_QR_URL_LENGTH = 900;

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

function createDefaultState(initialIds = []) {
  const cleanIds = [...new Set(initialIds.filter((id) => typeof id === 'string' && id.trim().length > 0))].slice(0, 500);
  return {
    version: 2,
    activeGroupId: 'default',
    groups: [
      {
        id: 'default',
        name: '我的收藏',
        spotIds: cleanIds,
        notes: {},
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
          .map((g, idx) => ({
            id: typeof g.id === 'string' && g.id ? g.id : `group-${idx}`,
            name: sanitizeShortText(g.name, MAX_GROUP_NAME_LEN) || '未命名清單',
            spotIds: Array.isArray(g.spotIds)
              ? [...new Set(g.spotIds.filter((id) => typeof id === 'string' && id.length > 0))]
              : [],
            notes: g.notes && typeof g.notes === 'object' ? g.notes : {},
            createdAt: g.createdAt || new Date().toISOString()
          }));
        const activeValid = sanitizedGroups.some((g) => g.id === parsed.activeGroupId);
        return {
          version: 2,
          activeGroupId: activeValid ? parsed.activeGroupId : sanitizedGroups[0].id,
          groups: sanitizedGroups
        };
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
  return {
    ...state,
    activeGroupId: nextActive,
    groups: remaining
  };
}

export function toggleSpotInGroup(state, groupId, spotId) {
  if (!spotId) return state;
  return {
    ...state,
    groups: state.groups.map((g) => {
      if (g.id !== groupId) return g;
      const exists = g.spotIds.includes(spotId);
      if (exists) {
        const nextNotes = { ...(g.notes || {}) };
        delete nextNotes[spotId];
        return {
          ...g,
          spotIds: g.spotIds.filter((id) => id !== spotId),
          notes: nextNotes
        };
      }
      return {
        ...g,
        spotIds: [spotId, ...g.spotIds]
      };
    })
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

async function decompressBytes(compressedBytes) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressedBytes);
    writer.close();
    const res = new Response(ds.readable);
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

/**
 * 將單一分組清單編碼為分享 Token（支援 deflate-raw 壓縮，自動附帶所需分片代碼）
 */
export async function encodeSharedCollection(group, shardIds = []) {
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

  const payload = {
    v: 2,
    n: sanitizeShortText(group.name, MAX_GROUP_NAME_LEN) || '分享行程',
    i: spotIds,
    s: cleanShards
  };
  if (Object.keys(cleanNotes).length > 0) {
    payload.m = cleanNotes;
  }

  const rawBytes = new TextEncoder().encode(JSON.stringify(payload));
  const compressed = await compressBytes(rawBytes);
  if (compressed && compressed.length < rawBytes.length) {
    return `z.${uint8ToBase64Url(compressed)}`;
  }
  return `p.${uint8ToBase64Url(rawBytes)}`;
}

/**
 * 安全解碼並驗證 #share= Token（強制長度截斷、筆數上限、合法分片白名單）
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

    return {
      name: sanitizeShortText(parsed.n, MAX_GROUP_NAME_LEN) || '旅伴分享清單',
      spotIds,
      notes,
      shards
    };
  } catch {
    return null;
  }
}

export function exportCollectionsJson(state) {
  return JSON.stringify(
    {
      app: 'japan-travel-map-guide',
      version: 2,
      exportedAt: new Date().toISOString(),
      groups: state.groups.map((g) => ({
        name: g.name,
        spotIds: g.spotIds,
        notes: g.notes || {}
      }))
    },
    null,
    2
  );
}

/**
 * 安全驗證並匯入 JSON 備份檔（合併至現有清單，不覆蓋原有資料）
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
  let importedGroupCount = 0;

  for (const rawGroup of parsed.groups) {
    if (nextGroups.length >= MAX_GROUPS) break;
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

    // If a group with same name exists, merge spotIds & notes; otherwise append new group
    const existingIdx = nextGroups.findIndex((g) => g.name === name);
    if (existingIdx >= 0) {
      const existing = nextGroups[existingIdx];
      nextGroups[existingIdx] = {
        ...existing,
        spotIds: [...new Set([...existing.spotIds, ...spotIds])],
        notes: { ...notes, ...(existing.notes || {}) }
      };
    } else {
      nextGroups.push({
        id: `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        spotIds,
        notes,
        createdAt: new Date().toISOString()
      });
    }
    importedGroupCount++;
  }

  if (importedGroupCount === 0) {
    throw new Error('沒有可匯入的有效群組資料');
  }

  return {
    state: {
      ...currentState,
      groups: nextGroups
    },
    importedGroupCount
  };
}
