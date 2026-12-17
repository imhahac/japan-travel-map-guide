import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMapFilters, useFilteredSpots } from '../../src/hooks/useMapFilters.js';

function runViewportFilter(spots, {
  viewport = null,
  syncWithMapBounds = true,
  selectedStation = null,
  sortMode = 'auto'
}) {
  const { result } = renderHook(() => {
    const filters = useMapFilters({
      externalPin: null,
      externalPins: [],
      sharedPreview: null,
      selectedSpot: null,
      isNearbyMode: false,
      mapViewport: viewport
    });
    return {
      filters,
      spotsState: useFilteredSpots({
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
        mapViewport: viewport
      })
    };
  });

  act(() => {
    result.current.filters.setSyncWithMapBounds(syncWithMapBounds);
    result.current.filters.setSortMode(sortMode);
    if (selectedStation) result.current.filters.setSelectedStation(selectedStation);
  });

  return result.current.spotsState.inBoundsSpots;
}

describe('Map Viewport Bounds Filter & Proximity Sort Tests (Real Hook)', () => {
  const sampleSpots = [
    {
      id: 'dining-ichiran-naha',
      name: '一蘭拉麵 那霸國際通店',
      prefecture: '沖繩縣',
      lat: 26.2165,
      lng: 127.6888,
      walkMinutes: 1
    },
    {
      id: 'dining-ichiran-asakusa',
      name: '一蘭拉麵 浅草店',
      prefecture: '東京都',
      lat: 35.7118,
      lng: 139.7975,
      walkMinutes: 2
    },
    {
      id: 'dining-matsuya-kinshicho',
      name: '松屋 錦糸町店',
      prefecture: '東京都',
      lat: 35.6968,
      lng: 139.8142,
      walkMinutes: 3
    },
    {
      id: 'dining-sukiya-ueno',
      name: 'すき家 上野店',
      prefecture: '東京都',
      lat: 35.7105,
      lng: 139.7758,
      walkMinutes: 4
    },
    {
      id: 'dining-sushiro-osaka',
      name: '壽司郎 大阪心齋橋店',
      prefecture: '大阪府',
      lat: 34.6710,
      lng: 135.5012,
      walkMinutes: 3
    }
  ];

  const tokyoViewport = {
    north: 35.735,
    south: 35.680,
    east: 139.835,
    west: 139.760,
    center: { lat: 35.697, lng: 139.814 }
  };

  it('地圖在東京時，應自動過濾掉沖繩那霸與大阪門市，僅保留可視區域內的東京門市', () => {
    const result = runViewportFilter(sampleSpots, {
      viewport: tokyoViewport,
      syncWithMapBounds: true
    });

    expect(result).toHaveLength(3);
    const ids = result.map(s => s.id);
    expect(ids).toContain('dining-ichiran-asakusa');
    expect(ids).toContain('dining-matsuya-kinshicho');
    expect(ids).toContain('dining-sukiya-ueno');
    expect(ids).not.toContain('dining-ichiran-naha');
    expect(ids).not.toContain('dining-sushiro-osaka');
  });

  it('視野內門市應依照離地圖視野中心的距離由近至遠排序', () => {
    const result = runViewportFilter(sampleSpots, {
      viewport: tokyoViewport,
      syncWithMapBounds: true
    });
    expect(result[0].name).toBe('松屋 錦糸町店');
  });

  it('若使用者關閉視野鎖定 (syncWithMapBounds: false)，應回傳全部門市並仍尊重 sortMode 排序', () => {
    const uenoStation = { name: '上野站', lat: 35.7138, lng: 139.7773 };
    const result = runViewportFilter(sampleSpots, {
      viewport: tokyoViewport,
      syncWithMapBounds: false,
      selectedStation: uenoStation,
      sortMode: 'station'
    });

    expect(result).toHaveLength(5);
    expect(result.map(s => s.id)).toContain('dining-ichiran-naha');
    expect(result[0].name).toBe('すき家 上野店');
  });

  it('當選中特定車站時，應以距離該車站的距離優先排序', () => {
    const uenoStation = { name: '上野站', lat: 35.7138, lng: 139.7773 };
    const result = runViewportFilter(sampleSpots, {
      viewport: tokyoViewport,
      syncWithMapBounds: true,
      selectedStation: uenoStation
    });
    expect(result[0].name).toBe('すき家 上野店');
  });
});
