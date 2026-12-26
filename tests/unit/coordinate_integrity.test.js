import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { calculateDistance } from '../../scripts/core/geo.js';
import { detectCoordinateClusters } from '../../scripts/core/validator.js';
import { isInvalidStationName } from '../../scripts/core/station_anchors.js';

describe('全站座標精度與車站主檔完整性回歸測試', () => {
  const spots = JSON.parse(fs.readFileSync(path.resolve('src/data/spots.json'), 'utf8'));
  const stations = JSON.parse(fs.readFileSync(path.resolve('src/data/stations.json'), 'utf8'));
  const stationMaster = JSON.parse(fs.readFileSync(path.resolve('src/data/station_master.json'), 'utf8'));

  it('任何單一品牌不得有 5 間以上門市聚集於同一組 4 位小數座標（防佔位座標漏洞）', () => {
    const clusters = detectCoordinateClusters(spots, 5);
    expect(clusters).toEqual([]);
  });

  it('全站門市不得包含海外地址、未分類行政區或超出日本國土邊界盒之座標', () => {
    const overseasRegex = /(Philippines|Indonesia|Thailand|Vietnam|Malaysia|Hong Kong|Singapore|Taiwan|China|Manila|Jakarta|Kowloon|Korea|Seoul|Busan|Taipei|Kaohsiung|Macau|Shanghai|Beijing|Bangkok|United States|Hawaii|Guam|Australia)/i;
    for (const s of spots) {
      expect(s.prefecture).toBeTruthy();
      expect(s.prefecture).not.toBe('其他');
      expect(s.lat).toBeGreaterThanOrEqual(24);
      expect(s.lat).toBeLessThanOrEqual(46);
      expect(s.lng).toBeGreaterThanOrEqual(122);
      expect(s.lng).toBeLessThanOrEqual(146.5);
      // 僅檢查地址欄位，避免日本國內餐廳店名含「China」「Taiwan」「Hong Kong」等詞彙誤報
      expect(s.address || '').not.toMatch(overseasRegex);
    }
  });

  it('車站清單不得殘留「〇〇主要車站」假站名，且飯店冒充車站數須 <= 5', () => {
    for (const st of stations) {
      expect(isInvalidStationName(st.name)).toBe(false);
    }
    const seedFallbacks = stationMaster.filter(s => String(s.source || '').startsWith('seed_hotel'));
    expect(seedFallbacks.length).toBeLessThanOrEqual(5);
  });

  it('全國核心樞紐車站座標與真實鐵道 WGS84 誤差必須 < 150 公尺', () => {
    const expectedHubs = {
      '東京站': [35.681236, 139.767125],
      '新宿站': [35.689592, 139.700413],
      '澀谷站': [35.658034, 139.701636],
      '新橋站': [35.666379, 139.758340],
      '日本橋站': [35.682479, 139.773634],
      '銀座站': [35.671989, 139.765111],
      '上野站': [35.713768, 139.777254],
      '京都站': [34.985849, 135.758767],
      '大阪站': [34.702485, 135.495951],
      '博多站': [33.590184, 130.420675],
      '札幌站': [43.068661, 141.350755]
    };

    for (const [name, [expLat, expLng]] of Object.entries(expectedHubs)) {
      const st = stations.find(s => s.name === name);
      expect(st, `缺少核心車站: ${name}`).toBeDefined();
      const dist = calculateDistance(st.lat, st.lng, expLat, expLng);
      expect(dist, `${name} 偏移 ${dist}m`).toBeLessThan(150);
    }
  });

  it('關鍵基準門市座標與步行時間必須精準無偏移', () => {
    const benchmarks = [
      { id: 'donki-92', lat: 35.666756, lng: 139.762217, maxDist: 50, maxWalk: 8 },
      { name: '渋谷ロフト', lat: 35.660847, lng: 139.699692, maxDist: 80, maxWalk: 10 },
      { name: '東戸塚ロフト', lat: 35.430286, lng: 139.558716, maxDist: 80, maxWalk: 20 },
      { name: 'Kojima × Bic Camera 成城店', lat: 35.665066, lng: 139.597412, maxDist: 80, maxWalk: 20 },
      { name: 'dining-mtfj-rokurinsha-61', id: 'dining-mtfj-rokurinsha-61', lat: 35.680594, lng: 139.76808, maxDist: 50, maxWalk: 3 }
    ];

    for (const bm of benchmarks) {
      const spot = bm.id ? spots.find(s => s.id === bm.id) : spots.find(s => s.name === bm.name);
      expect(spot).toBeDefined();
      const dist = calculateDistance(spot.lat, spot.lng, bm.lat, bm.lng);
      expect(dist, `${spot.name} 偏移 ${dist}m`).toBeLessThan(bm.maxDist);
      if (spot.nearestStation === '周邊生活圈') {
        expect(spot.walkMinutes).toBeNull();
      } else {
        expect(spot.walkMinutes).toBeLessThanOrEqual(bm.maxWalk);
      }
    }
  });
});
