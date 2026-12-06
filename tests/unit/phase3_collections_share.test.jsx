import { describe, it, expect, beforeEach } from 'vitest';
import {
  COLLECTIONS_STORAGE_KEY,
  LEGACY_FAVORITES_KEY,
  MAX_GROUP_NAME_LEN,
  MAX_NOTE_LEN,
  MAX_SHARED_SPOTS,
  loadCollectionsState,
  createGroup,
  renameGroup,
  deleteGroup,
  toggleSpotInGroup,
  setSpotNoteInGroup,
  encodeSharedCollection,
  decodeSharedCollection,
  exportCollectionsJson,
  mergeImportedCollectionsJson
} from '../../src/utils/collections.js';

describe('Phase 3 Acceptance Tests: Multi-Group Collections, Share URL & JSON Backup', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. 應自動將舊版 japan_guide_favorites_v1 向下相容遷移至 v2 分組結構', () => {
    localStorage.setItem(LEGACY_FAVORITES_KEY, JSON.stringify(['toyoko-00055', 'apa-no188']));
    const state = loadCollectionsState();

    expect(state.version).toBe(2);
    expect(state.groups).toHaveLength(1);
    expect(state.groups[0].name).toBe('我的收藏');
    expect(state.groups[0].spotIds).toEqual(['toyoko-00055', 'apa-no188']);
    expect(localStorage.getItem(COLLECTIONS_STORAGE_KEY)).not.toBeNull();
  });

  it('2. 分組 CRUD、加入/移除地標與個人短備註（含字數上限）應正確運作', () => {
    let state = loadCollectionsState();
    state = createGroup(state, '東京 Day 1 新宿');
    expect(state.groups).toHaveLength(2);
    const tokyoGroupId = state.activeGroupId;

    state = toggleSpotInGroup(state, tokyoGroupId, 'donki-709');
    expect(state.groups[1].spotIds).toContain('donki-709');

    const longNote = '這是一段非常長的備註內容'.repeat(20);
    state = setSpotNoteInGroup(state, tokyoGroupId, 'donki-709', longNote);
    expect(state.groups[1].notes['donki-709'].length).toBeLessThanOrEqual(MAX_NOTE_LEN);

    state = renameGroup(state, tokyoGroupId, '東京 Day 1 歌舞伎町');
    expect(state.groups[1].name).toBe('東京 Day 1 歌舞伎町');

    state = deleteGroup(state, tokyoGroupId);
    expect(state.groups).toHaveLength(1);
    // 不可刪除最後一個分組
    const afterAttemptDeleteLast = deleteGroup(state, state.groups[0].id);
    expect(afterAttemptDeleteLast.groups).toHaveLength(1);
  });

  it('3. 分享連結編解碼往返（Round-trip）應完整保留群組名稱、地標 ID、備註與跨分片代碼', async () => {
    const group = {
      id: 'g1',
      name: '沖繩＋東京必去',
      spotIds: ['toyoko-00055', 'apa-no188'],
      notes: { 'toyoko-00055': '美榮橋站走路1分' }
    };

    const token = await encodeSharedCollection(group, ['kyushu_okinawa', 'tokyo']);
    expect(token.startsWith('z.') || token.startsWith('p.')).toBe(true);

    const decoded = await decodeSharedCollection(token);
    expect(decoded).not.toBeNull();
    expect(decoded.name).toBe('沖繩＋東京必去');
    expect(decoded.spotIds).toEqual(['toyoko-00055', 'apa-no188']);
    expect(decoded.notes['toyoko-00055']).toBe('美榮橋站走路1分');
    expect(decoded.shards).toEqual(['kyushu_okinawa', 'tokyo']);
  });

  it('4. 解碼 #share= 應防禦畸形 Token、非法分片代碼、超長文字與超過上限筆數', async () => {
    expect(await decodeSharedCollection('invalid-token')).toBeNull();
    expect(await decodeSharedCollection('p.not-valid-base64!!!')).toBeNull();

    const hugeIds = Array.from({ length: 150 }, (_, i) => `spot-${i}`);
    const maliciousPayload = {
      v: 2,
      n: 'A'.repeat(100),
      i: hugeIds,
      s: ['tokyo', '../../etc/passwd', 'invalid_shard'],
      m: { 'spot-0': 'N'.repeat(200) }
    };
    const encoded = 'p.' + btoa(JSON.stringify(maliciousPayload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const decoded = await decodeSharedCollection(encoded);

    expect(decoded.name.length).toBeLessThanOrEqual(MAX_GROUP_NAME_LEN);
    expect(decoded.spotIds.length).toBe(MAX_SHARED_SPOTS);
    expect(decoded.shards).toEqual(['tokyo']);
    expect(decoded.notes['spot-0'].length).toBeLessThanOrEqual(MAX_NOTE_LEN);
  });

  it('5. JSON 匯出與匯入合併應正確保留既有清單並拒絕無效格式', () => {
    let state = loadCollectionsState();
    state = toggleSpotInGroup(state, 'default', 'toyoko-00055');
    const jsonText = exportCollectionsJson(state);

    let otherDeviceState = loadCollectionsState();
    otherDeviceState = createGroup(otherDeviceState, '大阪拉麵');
    otherDeviceState = toggleSpotInGroup(otherDeviceState, otherDeviceState.activeGroupId, 'ichiran-osaka');

    const { state: merged, importedGroupCount } = mergeImportedCollectionsJson(otherDeviceState, jsonText);
    expect(importedGroupCount).toBe(1);
    expect(merged.groups.find((g) => g.name === '我的收藏').spotIds).toContain('toyoko-00055');
    expect(merged.groups.find((g) => g.name === '大阪拉麵').spotIds).toContain('ichiran-osaka');

    expect(() => mergeImportedCollectionsJson(otherDeviceState, '{"invalid":true}')).toThrow();
  });
});
