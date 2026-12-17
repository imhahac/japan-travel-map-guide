import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import CurrencyTaxModal from '../../src/components/CurrencyTaxModal.jsx';
import TaxiAddressModal from '../../src/components/TaxiAddressModal.jsx';
import PhrasebookModal from '../../src/components/PhrasebookModal.jsx';
import {
  encodeSharedCollection,
  decodeSharedCollection,
  optimizeGroupRouteOrder,
  exportGroupToKml,
  exportGroupToGpx,
  formatGroupAsItineraryText,
  batchAddSpotsToGroup,
  loadCollectionsState,
  MAX_NOTE_LEN
} from '../../src/utils/collections.js';
import { buildMultiStopWalkingRouteUrl, buildTransitHopUrl } from '../../src/utils/navigation.js';
import { extractHotelSupplyBundle } from '../../src/utils/hotelCompare.js';
import { determineSubcategory } from '../../src/constants/taxonomy.js';
import { buildOfflineFallbackStyle } from '../../src/utils/mapGeoJson.js';

describe('Phase 2 Upgrades: Share v4 Schedule, Timeline, Exports, Calculator & Modals', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('1. #share= v4 應完整保留 Day/時段排程，且單筆備註上限放寬至 200 字', async () => {
    expect(MAX_NOTE_LEN).toBe(200);
    const group = {
      id: 'g1',
      name: '關西賞楓行程',
      spotIds: ['spot-a', 'spot-b'],
      notes: { 'spot-a': '預計 18:30 入座，已透過 Tabelog 預約 2 名吧台位，不可遲到超過 10 分鐘' },
      schedule: {
        'spot-a': { day: 2, slot: 'dinner' },
        'spot-b': { day: 3, slot: 'morning' }
      }
    };

    const token = await encodeSharedCollection(group, ['kinki'], {});
    const decoded = await decodeSharedCollection(token);
    expect(decoded.spotIds).toEqual(['spot-a', 'spot-b']);
    expect(decoded.schedule).toEqual({
      'spot-a': { day: 2, slot: 'dinner' },
      'spot-b': { day: 3, slot: 'morning' }
    });
  });

  it('2. 分日順路排應僅重排目標天數景點，並正確輸出分天 KML Folder、GPX 與 LINE 純文字行程', () => {
    const spotsById = new Map([
      ['d1-a', { id: 'd1-a', name: '新宿飯店', lat: 35.69, lng: 139.70, nearestStation: '新宿站', category: '飯店', phone: '03-1111-2222' }],
      ['d1-b', { id: 'd1-b', name: '台場海濱', lat: 35.62, lng: 139.77, nearestStation: '台場站', category: '美食餐廳' }],
      ['d1-c', { id: 'd1-c', name: '澀谷神座', lat: 35.66, lng: 139.70, nearestStation: '澀谷站', category: '美食餐廳' }],
      ['d2-a', { id: 'd2-a', name: '京都車站飯店', lat: 34.985, lng: 135.758, nearestStation: '京都站', category: '飯店' }]
    ]);

    const state = {
      version: 2,
      activeGroupId: 'g1',
      groups: [
        {
          id: 'g1',
          name: '東京京都跨城游',
          spotIds: ['d1-a', 'd2-a', 'd1-b', 'd1-c'],
          notes: { 'd1-c': '記得買券' },
          schedule: {
            'd1-a': { day: 1, slot: 'morning' },
            'd1-b': { day: 1, slot: 'dinner' },
            'd1-c': { day: 1, slot: 'lunch' },
            'd2-a': { day: 2, slot: 'night' }
          }
        }
      ]
    };

    // Only Day 1 reordered: d1-a -> d1-c (nearer Shibuya) -> d1-b (Odaiba); d2-a stays intact at its slot
    const optimized = optimizeGroupRouteOrder(state, 'g1', spotsById, null, 1);
    expect(optimized.groups[0].spotIds).toEqual(['d1-a', 'd2-a', 'd1-c', 'd1-b']);

    const kml = exportGroupToKml(optimized.groups[0], spotsById);
    expect(kml).toContain('<Folder>');
    expect(kml).toContain('<name>Day 1</name>');
    expect(kml).toContain('<name>Day 2</name>');

    const gpx = exportGroupToGpx(optimized.groups[0], spotsById);
    expect(gpx).toContain('<gpx version="1.1"');
    expect(gpx).toContain('<wpt lat="35.69" lon="139.7">');
    expect(gpx).toContain('<rtept lat="34.985" lon="135.758">');

    const lineText = formatGroupAsItineraryText(optimized.groups[0], spotsById);
    expect(lineText).toContain('📅 Day 1');
    expect(lineText).toContain('TEL: 03-1111-2222');
    expect(lineText).toContain('📝 記得買券');
  });

  it('3. buildMultiStopWalkingRouteUrl 與 buildTransitHopUrl 應正確切換步行／電車導航模式', () => {
    const a = { id: 'a', nameJa: '新宿駅', lat: 35.69, lng: 139.70 };
    const b = { id: 'b', nameJa: '東京駅', lat: 35.68, lng: 139.76 };
    const transitRoute = buildMultiStopWalkingRouteUrl([a, b], 'transit');
    expect(transitRoute.url).toContain('travelmode=transit');
    expect(buildTransitHopUrl(a, b)).toContain('travelmode=transit');
  });

  it('4. CurrencyTaxModal 應正確試算 10%/8% 含未稅、¥5,000 免稅門檻進度條與湊單購物籃', () => {
    render(<CurrencyTaxModal isOpen spotName="唐吉訶德 新宿店" onClose={() => {}} />);
    expect(screen.getByText(/已達 ¥5,000（未稅）免稅門檻/)).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('5500'), { target: { value: '3300' } });
    expect(screen.getByText(/¥2,000/)).toBeInTheDocument(); // 3300 / 1.1 = 3000 -> 2000 remaining

    fireEvent.click(screen.getByRole('button', { name: /加入湊單計算/ }));
    expect(screen.getByText(/已累計 1 件/)).toBeInTheDocument();
  });

  it('5. TaxiAddressModal 應大字顯示電話供車用導航，PhrasebookModal 應動態帶入店家專屬情境句', () => {
    const spot = {
      id: 'h-test',
      category: '飯店',
      name: '東橫INN 新宿歌舞伎町',
      nameJa: '東横INN新宿歌舞伎町',
      address: '〒160-0021 東京都新宿区歌舞伎町2-20-15',
      phone: '03-5155-1045'
    };

    render(<TaxiAddressModal spot={spot} onClose={() => {}} />);
    expect(screen.getByText('03-5155-1045')).toBeInTheDocument();
    cleanup();

    render(<PhrasebookModal isOpen spot={spot} onClose={() => {}} />);
    expect(screen.getByText(/專屬情境卡：東橫INN 新宿歌舞伎町/)).toBeInTheDocument();
    expect(screen.getByText(/東横INN新宿歌舞伎町までお願いします/)).toBeInTheDocument();
  });

  it('6. extractHotelSupplyBundle 與 batchAddSpotsToGroup 應精準彙整 600m 機能補給包並一鍵批次收藏', () => {
    const hotel = { id: 'h-shinjuku', category: '飯店', name: '東橫INN 新宿', lat: 35.690, lng: 139.700 };
    const conv = { id: 'c-711', category: '便利商店', brand: '7-Eleven', name: '7-11 新宿', lat: 35.691, lng: 139.701 };
    const drug = { id: 'd-matsukiyo', category: '購物藥妝', subcategory: '藥妝量販', brand: '松本清', name: '松本清 新宿', lat: 35.6915, lng: 139.7005 };
    const yosh = { id: 'f-yosh', category: '美食餐廳', brand: '吉野家', name: '吉野家 新宿', openingHours: '24小時營業', lat: 35.6908, lng: 139.7012 };
    const farSpot = { id: 'c-far', category: '便利商店', brand: '7-Eleven', name: '7-11 遠方', lat: 35.720, lng: 139.750 };

    const bundle = extractHotelSupplyBundle(hotel, [hotel, conv, drug, yosh, farSpot], 600);
    expect(bundle.hasAnyNearby).toBe(true);
    expect(bundle.nearestConvenience?.spot.id).toBe('c-711');
    expect(bundle.nearestDrugstore?.spot.id).toBe('d-matsukiyo');
    expect(bundle.nearestLateNight?.spot.id).toBe('f-yosh');
    expect(bundle.bundleSpots.map((s) => s.id)).toEqual(['h-shinjuku', 'c-711', 'd-matsukiyo', 'f-yosh']);

    const init = loadCollectionsState();
    const { state: afterBatch, addedCount } = batchAddSpotsToGroup(init, 'default', bundle.bundleSpots);
    expect(addedCount).toBe(4);
    expect(afterBatch.groups[0].spotIds).toHaveLength(4);
  });

  it('7. determineSubcategory 涵蓋全連鎖品牌且 buildOfflineFallbackStyle 無外部網路依賴', () => {
    expect(determineSubcategory('美食餐廳', '敘敘苑', '敘敘苑 新宿店')).toBe('燒肉');
    expect(determineSubcategory('美食餐廳', '丸亀製麺', '丸亀製麺')).toBe('烏龍麵');
    expect(determineSubcategory('美食餐廳', '天丼てんや', '天丼てんや')).toBe('天丼・炸物');
    expect(determineSubcategory('美食餐廳', '藍瓶咖啡', 'Blue Bottle')).toBe('咖啡');

    const offlineDark = buildOfflineFallbackStyle(true);
    expect(offlineDark.version).toBe(8);
    expect(offlineDark.glyphs).toBeUndefined();
    expect(offlineDark.sources['jp-offline-land'].data.features.length).toBeGreaterThanOrEqual(5);
  });
});
