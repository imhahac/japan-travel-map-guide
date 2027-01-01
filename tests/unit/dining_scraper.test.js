import { describe, it, expect } from 'vitest';
import {
  filterStoresWithinStationRadius,
  buildDiningSpots,
  DINING_STORES_SEED
} from '../../scripts/scrapers/dining.js';
import { cleanShakeShackAddress, cleanShakeShackHours } from '../../scripts/scrapers/crawl_shakeshack.js';
import { validateSpot } from '../../scripts/core/validator.js';
import sampleStations from '../fixtures/sample_station.json';
import sampleDining from '../fixtures/sample_dining.json';

describe('Dining & 500m Station Proximity Filter Tests', () => {
  describe('filterStoresWithinStationRadius (500m 演算法)', () => {
    it('距離車站 500 公尺內之門市應被保留，超出者應被嚴格過濾', () => {
      // 新宿站周邊 200m 門市
      const closeStore = {
        name: '新宿近站店',
        lat: 35.6896,
        lng: 139.7020
      };
      // 距離新宿站約 1.5 公里之遠門市
      const farStore = {
        name: '新宿郊區店',
        lat: 35.7050,
        lng: 139.7200
      };

      const result = filterStoresWithinStationRadius([closeStore, farStore], sampleStations, 500);
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('新宿近站店');
      expect(result[0].stationDistanceMeters).toBeLessThanOrEqual(500);
      expect(result[0].nearestStation).toBe('新宿站');
    });

    it('空列表或無符合者應安全返回空陣列', () => {
      const farStore = { name: '遠處', lat: 30.0, lng: 130.0 };
      const res = filterStoresWithinStationRadius([farStore], sampleStations, 500);
      expect(res).toHaveLength(0);
    });
  });

  describe('buildDiningSpots', () => {
    it('應正確建置平價美食門市且全部符合 Schema 驗證', () => {
      const spots = buildDiningSpots(DINING_STORES_SEED, sampleStations, 1000);
      expect(spots.length).toBeGreaterThanOrEqual(8);

      for (const s of spots) {
        expect(s.category).toBe('美食餐廳');
        expect(['吉野家', '松屋', 'すき家', '客美多咖啡', '一蘭拉麵']).toContain(s.brand);
        expect(s.id).toMatch(/^dining-/);
        expect(s.walkMinutes).toBeGreaterThan(0);

        const validation = validateSpot(s);
        expect(validation.isValid, `Dining spot ${s.name} failed: ${validation.errors.join(', ')}`).toBe(true);
      }
    });

    it('sampleDining 中的吉野家與松屋應包含 24小時營業 標籤', () => {
      const spots = buildDiningSpots(sampleDining, sampleStations, 1000);
      const yoshinoya = spots.find(s => s.brand === '吉野家');
      expect(yoshinoya).toBeDefined();
      expect(yoshinoya.tags).toContain('24小時營業');

      const matsuya = spots.find(s => s.brand === '松屋');
      expect(matsuya).toBeDefined();
      expect(matsuya.tags).toContain('24小時營業');
    });

    it('客美多咖啡應包含買飲料送早餐標籤', () => {
      const spots = buildDiningSpots(sampleDining, sampleStations, 1000);
      const komeda = spots.find(s => s.brand === '客美多咖啡');
      expect(komeda).toBeDefined();
      expect(komeda.tags).toContain('買飲料送早餐');
    });
  });

  describe('Shake Shack 資料清理與座標防偏移', () => {
    it('cleanShakeShackAddress 移除交通與設施雜訊並保留樓層/館名', () => {
      expect(cleanShakeShackAddress('〒150-0042 東京都渋谷区宇田川町１２－９ JouLe SHIBUYA 2階 渋谷駅 徒歩10分')).toBe(
        '〒150-0042 東京都渋谷区宇田川町１２－９ JouLe SHIBUYA 2階'
      );
      expect(cleanShakeShackAddress('〒151-8583 東京都渋谷区代々木2-2-1 新宿サザンテラス内 新宿駅 徒歩3分 ・キッズチェア ・無料Wi-Fi有り')).toBe(
        '〒151-8583 東京都渋谷区代々木2-2-1 新宿サザンテラス内'
      );
      expect(cleanShakeShackAddress('〒530-8224 大阪府大阪市北区梅田1-13-13 阪神梅田本店1F')).toBe(
        '〒530-8224 大阪府大阪市北区梅田1-13-13 阪神梅田本店1F'
      );
    });

    it('cleanShakeShackHours 移除年末年始公告且不回傳空字串', () => {
      expect(cleanShakeShackHours('OPEN 11:00 - L.O. 22:00 年末年始 1/1 CLOSE')).toBe('OPEN 11:00 - L.O. 22:00');
      expect(cleanShakeShackHours('年末年始は休まず営業 【東京ドームのイベントがない平日】 OPEN 11:00 - L.O. 18:30')).toBe(
        '【東京ドームのイベントがない平日】 OPEN 11:00 - L.O. 18:30'
      );
    });
  });
});
