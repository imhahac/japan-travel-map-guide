/**
 * 壓縮分享連結 (#share= v4) 編碼與安全解碼模組
 */

import {
  MAX_GROUP_NAME_LEN,
  MAX_NOTE_LEN,
  MAX_SHARED_SPOTS,
  MAX_SHARED_CUSTOM_SPOTS,
  SCHEDULE_SLOTS,
  VALID_SHARD_SET,
  isSafeRecordId,
  sanitizeShortText,
  sanitizeScheduleEntry,
  sanitizeScheduleMap,
  sanitizeCustomSpotRecord
} from './collectionsStorage.js';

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
    writer.write(inputBytes).catch(() => {});
    writer.close().catch(() => {});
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
    writer.write(compressedBytes).catch(() => {});
    writer.close().catch(() => {});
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
    v: 4,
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
  if (group.schedule && typeof group.schedule === 'object') {
    const cleanSched = sanitizeScheduleMap(group.schedule, new Set(spotIds));
    const compactSchedule = [];
    spotIds.forEach((id, idx) => {
      const entry = cleanSched[id];
      if (!entry) return;
      const slotIdx = entry.slot ? SCHEDULE_SLOTS.indexOf(entry.slot) : -1;
      compactSchedule.push([idx, entry.day || 0, slotIdx]);
    });
    if (compactSchedule.length > 0) {
      payload.d = compactSchedule;
    }
  }

  const rawBytes = new TextEncoder().encode(JSON.stringify(payload));
  const compressed = await compressBytes(rawBytes);
  if (compressed && compressed.length < rawBytes.length) {
    return `z.${uint8ToBase64Url(compressed)}`;
  }
  return `p.${uint8ToBase64Url(rawBytes)}`;
}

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

    const spotIds = [...new Set(parsed.i.filter((id) => isSafeRecordId(id)))].slice(0, MAX_SHARED_SPOTS);
    if (spotIds.length === 0) return null;

    const notes = {};
    if (parsed.m && typeof parsed.m === 'object') {
      for (const id of spotIds) {
        if (!Object.prototype.hasOwnProperty.call(parsed.m, id)) continue;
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

    const schedule = {};
    if (Array.isArray(parsed.d)) {
      for (const tuple of parsed.d.slice(0, MAX_SHARED_SPOTS)) {
        if (!Array.isArray(tuple) || tuple.length < 2) continue;
        const targetId = spotIds[Number(tuple[0])];
        if (!targetId) continue;
        const dayVal = Number(tuple[1]);
        const slotIdx = Number(tuple[2]);
        const clean = sanitizeScheduleEntry({
          day: dayVal > 0 ? dayVal : null,
          slot: slotIdx >= 0 && slotIdx < SCHEDULE_SLOTS.length ? SCHEDULE_SLOTS[slotIdx] : ''
        });
        if (clean) schedule[targetId] = clean;
      }
    }

    return {
      name: sanitizeShortText(parsed.n, MAX_GROUP_NAME_LEN) || '旅伴分享清單',
      spotIds,
      notes,
      schedule,
      shards,
      customSpots
    };
  } catch {
    return null;
  }
}
