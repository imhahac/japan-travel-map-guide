import { describe, it, expect } from 'vitest';
import { computeLivingCircleProfile, LIVING_CIRCLE_WEIGHTS } from '../../src/utils/livingCircleScore.js';
import { findDetourSupplies, computeDetourMeters } from '../../src/utils/detourSupply.js';
import { evaluateItineraryHealth } from '../../src/utils/itineraryHealth.js';
import { getJstDaypartInfo } from '../../src/utils/jstAdvisor.js';

const HOTEL = { id: 'h1', name: '測試飯店', category: '飯店', lat: 35.6896, lng: 139.7004, tags: ['免費早餐'] };
const STATIONS = [{ name: '新宿站', lat: 35.689592, lng: 139.700413 }];
const MOCK_SPOTS = [
  HOTEL,
  { id: 'c1', name: '7-Eleven 新宿', category: '便利商店', brand: '7-Eleven', lat: 35.6899, lng: 139.7006, openingHours: '24小時營業' },
  { id: 'd1', name: '松本清 新宿', category: '購物藥妝', brand: '松本清', lat: 35.6902, lng: 139.7010, tags: ['免稅'] },
  { id: 'd2', name: '大國藥妝 新宿', category: '購物藥妝', brand: '大國藥妝', lat: 35.6904, lng: 139.7002, tags: ['免稅', '0%免手續費'] },
  { id: 'r1', name: '一蘭 新宿', category: '美食餐廳', brand: '一蘭拉麵', lat: 35.6906, lng: 139.7008, openingHours: '24小時營業' },
  { id: 'b1', name: '客美多 新宿', category: '美食餐廳', brand: '客美多咖啡', lat: 35.6901, lng: 139.7001, nameJa: 'コメダ珈琲 ルミネ新宿' }
];

describe('聰明有智慧：7維生活圈雷達、JST 時段、順路補給與行程健檢', () => {
  it('1. 台灣旅客加權總和為 100 且雷達正確計算 7 維度分數', () => {
    const sum = Object.values(LIVING_CIRCLE_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBe(100);

    const profile = computeLivingCircleProfile(HOTEL, MOCK_SPOTS, STATIONS);
    expect(profile.dimensions).toHaveLength(7);
    expect(profile.totalScore).toBeGreaterThanOrEqual(70);
    expect(profile.hasHotelFreeBreakfast).toBe(true);
    const cvsDim = profile.dimensions.find((d) => d.key === 'cvs');
    expect(cvsDim.nearestSpot?.id).toBe('c1');
    expect(cvsDim.nearestMeters).toBeLessThan(100);
  });

  it('2. getJstDaypartInfo 依日本時區 (UTC+9) 正確切換早／午／晚／深夜', () => {
    expect(getJstDaypartInfo(new Date('2026-12-23T00:00:00Z')).id).toBe('morning');    // 09:00 JST
    expect(getJstDaypartInfo(new Date('2026-12-23T04:00:00Z')).id).toBe('daytime');    // 13:00 JST
    expect(getJstDaypartInfo(new Date('2026-12-23T10:00:00Z')).id).toBe('evening');    // 19:00 JST
    expect(getJstDaypartInfo(new Date('2026-12-23T15:00:00Z')).id).toBe('late_night'); // 00:00 JST
  });

  it('3. findDetourSupplies 找出走廊內繞路 <= 250m 之最順路門市', () => {
    const origin = { id: 'o1', name: '起點餐廳', lat: 35.6920, lng: 139.7010 };
    const midSpot = { id: 'm1', name: '走廊 7-11', category: '便利商店', lat: 35.6908, lng: 139.7007 };
    const farSpot = { id: 'f1', name: '遠方 7-11', category: '便利商店', lat: 35.6908, lng: 139.7100 };

    const dMid = computeDetourMeters(origin, midSpot, HOTEL);
    const dFar = computeDetourMeters(origin, farSpot, HOTEL);
    expect(dMid.detourMeters).toBeLessThan(60);
    expect(dFar.detourMeters).toBeGreaterThan(250);

    const res = findDetourSupplies(origin, HOTEL, [midSpot, farSpot], { maxDetourMeters: 250 });
    expect(res.items.map((it) => it.spot.id)).toEqual(['m1']);
    expect(res.gmapsUrl).toContain('waypoints=');
  });

  it('4. evaluateItineraryHealth：未填 tripStartDate 不誤報星期公休，填寫後精準警告', () => {
    const closedWedSpot = {
      id: 'w1',
      name: '週三公休名店',
      lat: 35.69,
      lng: 139.70,
      openingHours: '11:00～20:00 / 定休日: 水曜日'
    };
    const spotsMap = new Map([
      [HOTEL.id, HOTEL],
      [closedWedSpot.id, closedWedSpot]
    ]);
    // 2026-12-23 是星期三 (Day 1)
    const noDate = evaluateItineraryHealth(
      { spotIds: [HOTEL.id, closedWedSpot.id], schedule: { w1: { day: 1, slot: 'lunch' } }, tripStartDate: '' },
      spotsMap,
      'all'
    );
    expect(noDate.hasTripStartDate).toBe(false);
    expect(noDate.warnings.some((w) => w.type === 'holiday_conflict')).toBe(false);

    const withWedDate = evaluateItineraryHealth(
      { spotIds: [HOTEL.id, closedWedSpot.id], schedule: { w1: { day: 1, slot: 'lunch' } }, tripStartDate: '2026-12-23' },
      spotsMap,
      'all'
    );
    expect(withWedDate.hasTripStartDate).toBe(true);
    expect(withWedDate.warnings.some((w) => w.type === 'holiday_conflict')).toBe(true);
  });
});
