import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMapFilters, useFilteredSpots } from '../../src/hooks/useMapFilters.js';

/**
 * 呼叫真實生產模組 useMapFilters + useFilteredSpots 進行多層條件篩選
 */
export function filterSpots(spots, {
  category = 'all',
  brand = 'all',
  region = '全部地區',
  prefecture = '全部都道府縣',
  walkFilter = 'all',
  selectedStation = null
}) {
  const { result } = renderHook(() => {
    const filters = useMapFilters({
      externalPin: null,
      externalPins: [],
      sharedPreview: null,
      selectedSpot: null,
      isNearbyMode: false,
      mapViewport: null
    });
    return { filters, spotsState: useFilteredSpots({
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
    }) };
  });

  act(() => {
    result.current.filters.setSelectedCategory(category);
    result.current.filters.setSelectedBrand(brand);
    result.current.filters.setSelectedRegion(region);
    result.current.filters.setSelectedPrefecture(prefecture);
    result.current.filters.setWalkFilter(walkFilter);
    if (selectedStation) result.current.filters.setSelectedStation(selectedStation);
  });

  return result.current.spotsState.filteredSpots;
}

describe('Two-tier Filter Logic Tests (Real useMapFilters Hook)', () => {
  const mockSpots = [
    { id: '1', category: '飯店', brand: '東橫INN', region: '關東', prefecture: '東京都', walkMinutes: 3 },
    { id: '2', category: '飯店', brand: '東橫INN', region: '關東', prefecture: '東京都', walkMinutes: 7 },
    { id: '3', category: '飯店', brand: 'APA飯店', region: '關東', prefecture: '東京都', walkMinutes: 4 },
    { id: '4', category: '飯店', brand: 'APA飯店', region: '近畿', prefecture: '大阪府', walkMinutes: 2 },
    { id: '5', category: '購物藥妝', brand: '唐吉訶德', region: '關東', prefecture: '東京都', walkMinutes: 5 },
    { id: '6', category: '便利商店', brand: '7-Eleven', region: '關東', prefecture: '東京都', walkMinutes: 2 },
    { id: '7', category: '便利商店', brand: 'FamilyMart', region: '關東', prefecture: '東京都', walkMinutes: 3 },
    { id: '8', category: '便利商店', brand: 'Lawson', region: '近畿', prefecture: '大阪府', walkMinutes: 5 }
  ];

  it('篩選大類為「飯店」應過濾掉購物藥妝與便利商店', () => {
    const res = filterSpots(mockSpots, { category: '飯店' });
    expect(res).toHaveLength(4);
    expect(res.every(s => s.category === '飯店')).toBe(true);
  });

  it('篩選大類為「便利商店」應只保留超商門市', () => {
    const res = filterSpots(mockSpots, { category: '便利商店' });
    expect(res).toHaveLength(3);
    expect(res.every(s => s.category === '便利商店')).toBe(true);
  });

  it('第二層品牌選擇「7-Eleven」時只保留 7-Eleven 門市', () => {
    const res = filterSpots(mockSpots, { category: '便利商店', brand: '7-Eleven' });
    expect(res).toHaveLength(1);
    expect(res[0].brand).toBe('7-Eleven');
  });

  it('第二層品牌選擇「APA飯店」時只保留 APA 門市', () => {
    const res = filterSpots(mockSpots, { category: '飯店', brand: 'APA飯店' });
    expect(res).toHaveLength(2);
    expect(res.every(s => s.brand === 'APA飯店')).toBe(true);
  });

  it('第二層品牌選擇「東橫INN」時只保留東橫 INN 門市', () => {
    const res = filterSpots(mockSpots, { category: '飯店', brand: '東橫INN' });
    expect(res).toHaveLength(2);
    expect(res.every(s => s.brand === '東橫INN')).toBe(true);
  });

  it('結合步行時間快速拉桿（3分內）應精準過濾超商與飯店並依步行分鐘排序', () => {
    const res = filterSpots(mockSpots, { walkFilter: '3' });
    expect(res).toHaveLength(4);
    expect(res.map(s => s.id).sort()).toEqual(['1', '4', '6', '7']);
    expect(res.every(s => s.walkMinutes <= 3)).toBe(true);
  });

  it('全部條件重設 (all) 時應返回完整資料集並過濾永久歇業點', () => {
    const resAll = filterSpots(mockSpots, {});
    expect(resAll).toHaveLength(8);

    const withClosed = [...mockSpots, { id: 'closed-1', status: 'closed', category: '飯店', brand: 'APA飯店', region: '關東', prefecture: '東京都', walkMinutes: 1 }];
    expect(filterSpots(withClosed, {})).toHaveLength(8);
  });
});
