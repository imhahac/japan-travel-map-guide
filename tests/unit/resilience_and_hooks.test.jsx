import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, renderHook, act } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import ErrorBoundary from '../../src/components/ErrorBoundary.jsx';
import { useMapFilters, useFilteredSpots } from '../../src/hooks/useMapFilters.js';
import { useNearbyGps } from '../../src/hooks/useNearbyGps.js';
import {
  loadCollectionsState,
  COLLECTIONS_STORAGE_KEY,
  decodeSharedCollection,
  encodeSharedCollection
} from '../../src/utils/collections.js';
import { loadMetaIndex, resetDataLoaderCache } from '../../src/utils/dataLoader.js';
import { evaluateJapanOpenStatus } from '../../src/utils/features.js';
import { extractHoursFromLegacyNotes, normalizeOpeningHoursText } from '../../scripts/core/enrichment_merger.js';

describe('Resilience, Security, Hook & Service Worker Behavior Tests', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    resetDataLoaderCache();
    vi.unstubAllGlobals();
  });

  it('1. ErrorBoundary 應攔截元件崩潰與動態 Chunk 失敗並提供恢復介面', () => {
    const spyErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldFail = true;
    const BrokenChild = () => {
      if (shouldFail) throw new Error('Generic render crash');
      return <div>OK_CHILD</div>;
    };

    render(
      <ErrorBoundary compact title="測試模組失敗" onClose={() => {}}>
        <BrokenChild />
      </ErrorBoundary>
    );
    expect(screen.getByText('測試模組失敗')).toBeInTheDocument();

    shouldFail = false;
    fireEvent.click(screen.getByRole('button', { name: '重試' }));
    expect(screen.getByText('OK_CHILD')).toBeInTheDocument();
    spyErr.mockRestore();
  });

  it('2. collections.js 應封鎖 __proto__/constructor 鍵並於損壞 JSON 時保留備份', async () => {
    localStorage.setItem(COLLECTIONS_STORAGE_KEY, '{corrupt_json');
    const recovered = loadCollectionsState();
    expect(recovered.groups).toHaveLength(1);
    expect(localStorage.getItem(`${COLLECTIONS_STORAGE_KEY}_corrupt_backup`)).toBe('{corrupt_json');

    const token = await encodeSharedCollection(
      { name: 'Test', spotIds: ['spot-1', '__proto__'], notes: { '__proto__': 'bad', 'spot-1': 'ok' } },
      ['tokyo'],
      {}
    );
    const decoded = await decodeSharedCollection(token);
    expect(decoded.spotIds).toEqual(['spot-1']);
    expect(Object.prototype.hasOwnProperty.call(decoded.notes, '__proto__')).toBe(false);
  });

  it('3. dataLoader 遇 HTTP 錯誤應清理 inFlight 讓後續重試可恢復', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ totalSpots: 123 }) });
    vi.stubGlobal('fetch', fetchMock);

    await expect(loadMetaIndex()).rejects.toThrow('HTTP 503');
    const second = await loadMetaIndex();
    expect(second.totalSpots).toBe(123);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('4. useMapFilters Option A：開啟營業中過濾應準確統計未附時間名店並支援保留切換', () => {
    const spots = [
      { id: '1', category: '美食餐廳', name: '24H 牛丼', openingHours: '24小時營業' },
      { id: '2', category: '米其林餐廳', name: '米其林三星壽司', openingHours: '' },
      { id: '3', category: 'Tabelog名店', name: '百名店拉麵', openingHours: '' }
    ];

    const { result } = renderHook(() => {
      const filters = useMapFilters({
        externalPin: null,
        externalPins: [],
        sharedPreview: null,
        selectedSpot: null,
        isNearbyMode: false,
        mapViewport: null
      });
      const res = useFilteredSpots({
        combinedSpots: spots,
        filters,
        externalPin: null,
        externalPins: [],
        sharedPreview: null,
        sharedSpotSet: null,
        activeGroup: null,
        activeGroupSpotSet: new Set(),
        isNearbyMode: false,
        userLocation: null,
        nearbyRadius: 1000,
        mapViewport: null
      });
      return { filters, res };
    });

    act(() => {
      result.current.filters.setOpenNowOnly(true);
    });
    expect(result.current.res.unknownHoursExcludedCount).toBe(2);
    expect(result.current.res.filteredSpots.map((s) => s.id)).toEqual(['1']);

    act(() => {
      result.current.filters.setIncludeUnknownHours(true);
    });
    expect(result.current.res.unknownHoursExcludedCount).toBe(2);
    expect(result.current.res.filteredSpots).toHaveLength(3);
  });

  it('5. useNearbyGps 定位中應忽略重複點擊，成功後自動開啟我附近模式並飛行地圖', async () => {
    const flyTo = vi.fn();
    const ensureShardsLoaded = vi.fn(async () => []);
    const showToast = vi.fn();
    const onEnterNearby = vi.fn();
    let geoCb;
    const getCurrentPosition = vi.fn((cb) => {
      geoCb = cb;
    });
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });

    const { result } = renderHook(() =>
      useNearbyGps({
        ensureShardsLoaded,
        mapControlsRef: { current: { flyTo } },
        showToast,
        onEnterNearby,
        onExitNearby: vi.fn()
      })
    );

    act(() => {
      result.current.toggleNearby();
      result.current.toggleNearby(); // second click while locating should be ignored
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);

    await act(async () => {
      await geoCb({ coords: { latitude: 35.6812, longitude: 139.7671, accuracy: 20 } });
    });
    expect(result.current.isNearbyMode).toBe(true);
    expect(onEnterNearby).toHaveBeenCalledTimes(1);
    expect(flyTo).toHaveBeenCalledWith(35.6812, 139.7671, 15);
  });

  it('6. Service Worker (public/sw.js) 應以 ignoreSearch 回退離線 JSON，並為 /assets/ 提供 503 降級', async () => {
    const swSource = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
    const listeners = {};
    const store = new Map([['https://example.com/data/meta_index.json', { ok: true, status: 200, body: '{"totalSpots":20297}' }]]);
    const cacheObj = {
      addAll: vi.fn(async () => {}),
      put: vi.fn(async () => {}),
      match: vi.fn(async (req, opts) => {
        const key = typeof req === 'string' ? req : req.url;
        const clean = opts?.ignoreSearch ? key.split('?')[0] : key;
        return store.get(clean) || null;
      })
    };
    const sandbox = {
      self: {
        location: { origin: 'https://example.com' },
        addEventListener: (ev, fn) => { listeners[ev] = fn; },
        skipWaiting: vi.fn(async () => {}),
        clients: { claim: vi.fn(async () => {}) }
      },
      caches: {
        open: vi.fn(async () => cacheObj),
        match: vi.fn(async (req, opts) => cacheObj.match(req, opts)),
        keys: vi.fn(async () => []),
        delete: vi.fn(async () => true)
      },
      fetch: vi.fn(async () => {
        throw new Error('Network offline');
      }),
      URL,
      Response
    };

    vm.runInNewContext(swSource, sandbox);
    expect(typeof listeners.fetch).toBe('function');

    let dataPromise;
    listeners.fetch({
      request: { method: 'GET', url: 'https://example.com/data/meta_index.json?v=abc123', mode: 'cors' },
      respondWith: (p) => { dataPromise = p; }
    });
    const dataRes = await dataPromise;
    expect(dataRes.status).toBe(200);

    let assetPromise;
    listeners.fetch({
      request: { method: 'GET', url: 'https://example.com/assets/chunk-xyz.js', mode: 'cors' },
      respondWith: (p) => { assetPromise = p; }
    });
    const assetRes = await assetPromise;
    expect(assetRes.status).toBe(503);
  });

  it('7. evaluateJapanOpenStatus 應正確判斷前/後置「定休日：水曜日」與無空白黏合週間「月～金11:00-22:00」', () => {
    const wed13Jst = new Date('2026-12-16T04:00:00.000Z'); // 2026-12-16 Wed 13:00 JST
    expect(evaluateJapanOpenStatus('定休日：水曜日 / 11:00-22:00', wed13Jst).status).toBe('closed');
    expect(evaluateJapanOpenStatus('11:00-22:00 / 定休日：水曜日', wed13Jst).status).toBe('closed');
    expect(evaluateJapanOpenStatus('月～金11:00-22:00', wed13Jst).status).toBe('open');
  });

  it('8. extractHoursFromLegacyNotes 與 normalizeOpeningHoursText 不得誤吞後續地址／電話字串', () => {
    const rawNote = 'なか卯 人形町店，營業時間：4:00～翌3:00，地址：東京都中央区日本橋人形町1-2-5 ERVIC人形町ビル。';
    expect(extractHoursFromLegacyNotes(rawNote)).toBe('4:00～翌3:00');
    expect(normalizeOpeningHoursText('4:00～翌3:00, 地址:東京都中央区日本橋人形町1-2-5')).toBe('4:00～翌3:00');
  });
});
