import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { compareHotelsSurrounding } from '../../src/utils/hotelCompare.js';
import {
  loadCollectionsState,
  reorderSpotInGroup,
  addManualPinToGroup
} from '../../src/utils/collections.js';
import { buildMultiStopWalkingRouteUrl, MAX_MULTI_STOP_ROUTE_POINTS } from '../../src/utils/navigation.js';
import HotelCompareModal from '../../src/components/HotelCompareModal.jsx';
import ManualPinModal from '../../src/components/ManualPinModal.jsx';

describe('v0.4.0 Hotel 500m Compare, Manual Drop Pin & Route Mode Tests', () => {
  afterEach(() => {
    localStorage.clear();
    cleanup();
  });

  it('1. compareHotelsSurrounding 應精準計算 500m 內車站、美食、藥妝、超商並標記勝出飯店', () => {
    const hotelA = {
      id: 'h-a',
      name: '東橫INN 上野',
      brand: '東橫INN',
      category: '飯店',
      prefecture: '東京都',
      nearestStation: '上野站',
      walkMinutes: 3,
      lat: 35.713,
      lng: 139.777,
      tags: ['免費早餐']
    };
    const hotelB = {
      id: 'h-b',
      name: 'APA 飯店 淺草',
      brand: 'APA飯店',
      category: '飯店',
      prefecture: '東京都',
      nearestStation: '淺草站',
      walkMinutes: 6,
      lat: 35.711,
      lng: 139.796,
      tags: ['大浴場']
    };

    const allSpots = [
      hotelA,
      hotelB,
      // 200m from hotelA -> food
      { id: 'f1', name: '拉麵1', category: '美食餐廳', lat: 35.7135, lng: 139.7775 },
      { id: 'f2', name: '拉麵2', category: '美食餐廳', lat: 35.714, lng: 139.778 },
      // 150m from hotelA -> convenience
      { id: 'c1', name: '7-11', category: '便利商店', lat: 35.7132, lng: 139.7772 },
      // 150m from hotelB -> shopping
      { id: 's1', name: '唐吉訶德', category: '購物藥妝', lat: 35.7112, lng: 139.7962 }
    ];
    const stations = [
      { name: '上野站', lat: 35.7137, lng: 139.7772 },
      { name: '稻荷町站', lat: 35.7114, lng: 139.7824 },
      { name: '淺草站', lat: 35.7106, lng: 139.7975 }
    ];

    const res = compareHotelsSurrounding([hotelA, hotelB], allSpots, stations, 500);
    expect(res.items).toHaveLength(2);
    expect(res.items[0].foodCount).toBe(2);
    expect(res.items[0].convenienceCount).toBe(1);
    expect(res.items[0].totalAmenities).toBe(3);
    expect(res.items[1].shoppingCount).toBe(1);
    expect(res.winners.walkMinutes.has('h-a')).toBe(true);
    expect(res.winners.foodCount.has('h-a')).toBe(true);
    expect(res.winners.shoppingCount.has('h-b')).toBe(true);
    expect(res.winners.totalAmenities.has('h-a')).toBe(true);
  });

  it('2. reorderSpotInGroup 與 addManualPinToGroup 應正確調整行程順序、驗證日本座標與清洗網址', () => {
    localStorage.clear();
    let state = loadCollectionsState();
    const gId = state.groups[0].id;

    // Invalid out-of-Japan coordinates rejected
    const badRes = addManualPinToGroup(state, gId, { name: '海外點', lat: 25.03, lng: 121.56 });
    expect(badRes).toEqual({ state, spot: null });

    const r1 = addManualPinToGroup(state, gId, {
      name: '巷弄隱藏拉麵',
      lat: 35.6812,
      lng: 139.7671,
      referenceUrl: 'https://tabelog.com/tw/tokyo/A1301/130001/?utm_source=ig',
      note: '預約 19:00'
    });
    state = r1.state;
    expect(r1.spot.referenceUrl).toBe('https://tabelog.com/tw/tokyo/A1301/130001/');
    expect(state.groups[0].notes[r1.spot.id]).toBe('預約 19:00');

    const r2 = addManualPinToGroup(state, gId, { name: '第二站甜點', lat: 35.685, lng: 139.77 });
    state = r2.state;
    // Note: toggleSpotInGroup prepends newest item, so r2 is at index 0, r1 at index 1
    expect(state.groups[0].spotIds[0]).toBe(r2.spot.id);
    expect(state.groups[0].spotIds[1]).toBe(r1.spot.id);

    // Move r1 up (-1) -> r1 becomes index 0
    state = reorderSpotInGroup(state, gId, r1.spot.id, -1);
    expect(state.groups[0].spotIds[0]).toBe(r1.spot.id);
    expect(state.groups[0].spotIds[1]).toBe(r2.spot.id);
  });

  it('3. buildMultiStopWalkingRouteUrl 應清除店名管線字元並於超過 10 站時安全截斷', () => {
    const spots = Array.from({ length: 12 }, (_, i) => ({
      name: `站點 ${i + 1} | 分店`,
      address: `東京都新宿区1-${i + 1}`,
      lat: 35.69 + i * 0.001,
      lng: 139.7 + i * 0.001
    }));

    const res = buildMultiStopWalkingRouteUrl(spots);
    expect(res.totalCount).toBe(12);
    expect(res.usedCount).toBe(MAX_MULTI_STOP_ROUTE_POINTS);
    expect(res.isTruncated).toBe(true);
    expect(res.url).toContain('travelmode=walking');
    expect(res.url).toContain('waypoints=');
    // Ensure pipe characters inside spot names were stripped so only %7C separates waypoints
    const wpParam = new URL(res.url).searchParams.get('waypoints');
    expect(wpParam.split('|')).toHaveLength(8);
  });

  it('4. HotelCompareModal 與 ManualPinModal 應正常渲染、支援驗證並於送出時回傳乾淨資料', () => {
    const h1 = { id: 'h1', name: '東橫INN 上野', brand: '東橫INN', prefecture: '東京都', lat: 35.713, lng: 139.777, walkMinutes: 3 };
    const h2 = { id: 'h2', name: 'APA 飯店 淺草', brand: 'APA飯店', prefecture: '東京都', lat: 35.711, lng: 139.796, walkMinutes: 5 };

    render(
      <HotelCompareModal
        isOpen
        hotels={[h1, h2]}
        allSpots={[h1, h2]}
        stations={[]}
        onClose={() => {}}
      />
    );
    expect(screen.getByText(/500m 生活圈 PK 比較/)).toBeInTheDocument();
    expect(screen.getByText('東橫INN 上野')).toBeInTheDocument();
    expect(screen.getByText('APA 飯店 淺草')).toBeInTheDocument();
    cleanup();

    const onSave = vi.fn();
    render(
      <ManualPinModal
        coords={{ lat: 35.68123, lng: 139.76712 }}
        groups={[{ id: 'default', name: '我的收藏', spotIds: [] }]}
        activeGroupId="default"
        onSave={onSave}
        onClose={() => {}}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/隱藏版巷弄拉麵/), { target: { value: '秘密咖啡廳' } });
    fireEvent.change(screen.getByPlaceholderText(/tabelog\.com/), { target: { value: 'https://tabelog.com/tw/tokyo/123/?utm_medium=share' } });
    fireEvent.click(screen.getByRole('button', { name: /建立並存入分組/ }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][1].name).toBe('秘密咖啡廳');
    expect(onSave.mock.calls[0][1].referenceUrl).toBe('https://tabelog.com/tw/tokyo/123/');
  });
});
