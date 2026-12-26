import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import {
  translateToJapaneseQuery,
  normalizePhotonFeatures,
  normalizeGsiFeatures,
  dedupeExternalResults,
  resetExternalSearchCache
} from '../../src/utils/externalSearch.js';
import {
  loadCollectionsState,
  createGroup,
  deleteGroup,
  toggleSpotInGroup,
  encodeSharedCollection,
  decodeSharedCollection,
  exportCollectionsJson,
  mergeImportedCollectionsJson,
  MAX_SHARED_CUSTOM_SPOTS
} from '../../src/utils/collections.js';
import { checkStaticVersion } from '../../src/utils/versionCheck.js';
import MapSearchBar from '../../src/components/MapSearchBar.jsx';

describe('v0.3.0 External Unlisted Place Search & Custom Spots', () => {
  afterEach(() => {
    cleanup();
    resetExternalSearchCache();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('1. translateToJapaneseQuery 應正確轉換台灣旅人常用日本景點詞彙', () => {
    expect(translateToJapaneseQuery('東京晴空塔')).toBe('東京スカイツリー');
    expect(translateToJapaneseQuery('美麗海水族館')).toBe('沖縄美ら海水族館');
    expect(translateToJapaneseQuery('藍瓶咖啡 新宿')).toBe('Blue Bottle Coffee 新宿');
    expect(translateToJapaneseQuery('淺草寺')).toBe('浅草寺');
  });

  it('2. normalizeGsiFeatures 應嚴格過濾「東」字誤配的北海道札幌東區結果，僅保留高度相關日本地點', () => {
    const fakeGsiData = [
      {
        geometry: { coordinates: [141.3634, 43.0761] },
        properties: { title: '北海道札幌市東区北七条東' }
      },
      {
        geometry: { coordinates: [139.8107, 35.7101] },
        properties: { title: '東京都墨田区押上１丁目１−２ 東京スカイツリー' }
      },
      {
        // Out of Japan bounds (Taipei)
        geometry: { coordinates: [121.5654, 25.033] },
        properties: { title: '東京都墨田区押上 假資料' }
      }
    ];

    const res = normalizeGsiFeatures(fakeGsiData, '東京晴空塔', '東京スカイツリー');
    expect(res).toHaveLength(1);
    expect(res[0].name).toContain('東京スカイツリー');
    expect(res[0].isExternal).toBe(true);
    expect(res[0].lat).toBeCloseTo(35.7101, 3);
  });

  it('3. normalizePhotonFeatures 與 dedupeExternalResults 應過濾海外座標並在 50m 內自動去重', () => {
    const photonFeatures = [
      {
        geometry: { coordinates: [139.7016, 35.658] },
        properties: { name: 'Blue Bottle Coffee Shibuya', state: '東京都', city: '渋谷区' }
      },
      {
        // 10m away duplicate
        geometry: { coordinates: [139.70165, 35.65805] },
        properties: { name: 'Blue Bottle Coffee Shibuya (dup)', state: '東京都', city: '渋谷区' }
      },
      {
        // Outside Japan (San Francisco)
        geometry: { coordinates: [-122.4194, 37.7749] },
        properties: { name: 'Blue Bottle Coffee SF', state: 'California' }
      }
    ];

    const normalized = normalizePhotonFeatures({ features: photonFeatures });
    expect(normalized).toHaveLength(2); // SF filtered out

    const deduped = dedupeExternalResults(normalized, 50);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].name).toBe('Blue Bottle Coffee Shibuya');
    expect(deduped[0].prefecture).toBe('東京都');
  });

  it('4. collections.js 應完整支援自訂私房點儲存、自動 GC 清理、#share 往返與 JSON 匯出匯入', async () => {
    const customPlace = {
      id: 'ext_357101_1398107',
      name: '東京スカイツリー',
      lat: 35.710063,
      lng: 139.8107,
      address: '東京都墨田区押上1-1-2',
      prefecture: '東京都',
      region: '關東',
      isExternal: true
    };

    localStorage.clear();
    let state = loadCollectionsState();
    const g1Id = state.groups[0].id;

    // Save external place into group -> persisted into customSpots
    state = toggleSpotInGroup(state, g1Id, customPlace.id, customPlace);
    expect(state.groups[0].spotIds).toContain(customPlace.id);
    expect(state.customSpots[customPlace.id]).toBeDefined();
    expect(state.customSpots[customPlace.id].isCustom).toBe(true);
    expect(state.customSpots[customPlace.id].category).toBe('自訂私房點');

    // #share= round-trip preserves customSpots
    const token = await encodeSharedCollection(state.groups[0], ['tokyo'], state.customSpots);
    expect(typeof token).toBe('string');
    const decoded = await decodeSharedCollection(token);
    expect(decoded).not.toBeNull();
    expect(decoded.spotIds).toContain(customPlace.id);
    expect(decoded.customSpots[customPlace.id]).toBeDefined();
    expect(decoded.customSpots[customPlace.id].name).toBe('東京スカイツリー');
    expect(decoded.customSpots[customPlace.id].lat).toBeCloseTo(35.71006, 4);

    // JSON export & import preserves customSpots
    const rawJson = exportCollectionsJson(state);
    localStorage.clear();
    const fresh = loadCollectionsState();
    const { state: merged } = mergeImportedCollectionsJson(fresh, rawJson);
    expect(merged.customSpots[customPlace.id]).toBeDefined();

    // Auto GC: removing from the only referencing group cleans customSpots
    const afterRemove = toggleSpotInGroup(state, g1Id, customPlace.id);
    expect(afterRemove.customSpots[customPlace.id]).toBeUndefined();

    // Auto GC on deleteGroup
    let state2 = createGroup(state, '第二行程');
    const g2Id = state2.groups[1].id;
    const onlyInG2 = { ...customPlace, id: 'ext_356580_1397016', name: '澀谷私房咖啡' };
    state2 = toggleSpotInGroup(state2, g2Id, onlyInG2.id, onlyInG2);
    expect(state2.customSpots[onlyInG2.id]).toBeDefined();
    const afterDel = deleteGroup(state2, g2Id);
    expect(afterDel.customSpots[onlyInG2.id]).toBeUndefined();
    expect(afterDel.customSpots[customPlace.id]).toBeDefined(); // still in g1
  });

  it('5. encodeSharedCollection 應將分享的自訂私房點上限控制在 MAX_SHARED_CUSTOM_SPOTS (20)', async () => {
    const customSpots = {};
    const spotIds = [];
    for (let i = 0; i < 25; i++) {
      const id = `ext_custom_${i}`;
      spotIds.push(id);
      customSpots[id] = {
        id,
        name: `私房點 ${i}`,
        lat: 35.68 + i * 0.001,
        lng: 139.76 + i * 0.001,
        address: '東京都',
        isCustom: true
      };
    }

    const token = await encodeSharedCollection(
      { id: 'grp_test', name: '超多私房點', spotIds, notes: {} },
      ['tokyo'],
      customSpots
    );
    const decoded = await decodeSharedCollection(token);
    expect(Object.keys(decoded.customSpots).length).toBe(MAX_SHARED_CUSTOM_SPOTS);
  });

  it('6. MapSearchBar 在本地 0 命中時應顯示「線上搜尋日本真實地點」與 Google Maps 保底連結，點擊後可選取外部結果', async () => {
    const mockFetch = vi.fn(async (url) => {
      if (String(url).includes('photon.komoot.io')) {
        return {
          ok: true,
          json: async () => ({
            features: [
              {
                geometry: { coordinates: [139.8107, 35.7101] },
                properties: {
                  name: '東京スカイツリー',
                  state: '東京都',
                  city: '墨田区',
                  street: '押上'
                }
              }
            ]
          })
        };
      }
      return { ok: true, json: async () => [] };
    });
    vi.stubGlobal('fetch', mockFetch);

    const onSelectExternalSpot = vi.fn();
    render(
      <MapSearchBar
        stations={[]}
        airports={[]}
        spots={[]}
        onSelectExternalSpot={onSelectExternalSpot}
      />
    );

    const input = screen.getByRole('combobox', { name: /搜尋地圖/ });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '東京晴空塔' } });

    const onlineBtn = await screen.findByRole('button', { name: /線上搜尋日本真實地點「東京晴空塔」/ });
    expect(onlineBtn).toBeInTheDocument();

    const gmapsLink = screen.getByRole('link', { name: /直接用 Google Maps 搜尋/ });
    expect(gmapsLink).toHaveAttribute(
      'href',
      expect.stringContaining('https://www.google.com/maps/search/?api=1&query=')
    );

    fireEvent.click(onlineBtn);

    const resultBtn = await screen.findByRole('button', { name: /東京スカイツリー/ });
    fireEvent.click(resultBtn);

    await waitFor(() => {
      expect(onSelectExternalSpot).toHaveBeenCalledTimes(1);
    });
    expect(onSelectExternalSpot.mock.calls[0][0].name).toBe('東京スカイツリー');
    expect(onSelectExternalSpot.mock.calls[0][0].isExternal).toBe(true);
  });

  it('7. checkStaticVersion 應正確比對線上 version.json 的版本號與 Build Hash', async () => {
    const sameFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ version: '0.3.0', buildHash: 'abc1234', buildTime: '2026-12-07 09:46' })
    }));
    const latestRes = await checkStaticVersion({
      currentVersion: '0.3.0',
      currentBuildHash: 'abc1234',
      fetchImpl: sameFetch
    });
    expect(latestRes.status).toBe('latest');

    const newerFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ version: '0.3.0', buildHash: 'def5678', buildTime: '2026-12-07 10:00' })
    }));
    const updateRes = await checkStaticVersion({
      currentVersion: '0.3.0',
      currentBuildHash: 'abc1234',
      fetchImpl: newerFetch
    });
    expect(updateRes.status).toBe('update_available');
    expect(updateRes.remoteBuildHash).toBe('def5678');
  });
});
