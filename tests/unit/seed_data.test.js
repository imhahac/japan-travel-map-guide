import { describe, it, expect } from 'vitest';
import spots from '../../src/data/spots.json';
import toyokoSeed from '../../src/data/toyoko_seed.json';
import { validateSpot } from '../../scripts/core/validator.js';

describe('Seed Datasets Integrity Tests', () => {
  it('spots.json 中的每一筆資料皆具備品牌欄位且符合 Schema 驗證', () => {
    expect(spots.length).toBeGreaterThanOrEqual(28000);
    for (const spot of spots) {
      expect(spot.brand).toBeDefined();
      expect(typeof spot.brand).toBe('string');
      expect(spot.brand.trim()).not.toBe('');
      const validation = validateSpot(spot);
      expect(validation.isValid, `Spot ${spot.name} (${spot.id}) failed validation: ${validation.errors.join(', ')}`).toBe(true);
    }
  });

  it('toyoko_seed.json 中的每一筆資料皆為東橫INN且符合 Schema 驗證', () => {
    expect(toyokoSeed.length).toBeGreaterThanOrEqual(347);
    for (const spot of toyokoSeed) {
      expect(spot.brand).toBe('東橫INN');
      const validation = validateSpot(spot);
      expect(validation.isValid, `Toyoko seed ${spot.name} failed: ${validation.errors.join(', ')}`).toBe(true);
    }
  });

  it('apa_seed.json 中的每一筆資料皆為APA飯店且符合 Schema 驗證', async () => {
    const { default: apaSeed } = await import('../../src/data/apa_seed.json');
    expect(apaSeed.length).toBeGreaterThanOrEqual(20);
    for (const spot of apaSeed) {
      expect(spot.brand).toBe('APA飯店');
      const validation = validateSpot(spot);
      expect(validation.isValid, `APA seed ${spot.name} failed: ${validation.errors.join(', ')}`).toBe(true);
    }
  });

  it('shopping_seed.json 中的每一筆資料皆為購物藥妝連鎖且符合 Schema 驗證', async () => {
    const { default: shoppingSeed } = await import('../../src/data/shopping_seed.json');
    expect(shoppingSeed.length).toBeGreaterThanOrEqual(25);
    const validBrands = ['唐吉訶德', '松本清', 'Bic Camera', 'Kojima × Bic Camera', 'Sofmap (ソフマップ)', '友都八喜 (Yodobashi)'];
    for (const spot of shoppingSeed) {
      expect(validBrands).toContain(spot.brand);
      expect(spot.category).toBe('購物藥妝');
      const validation = validateSpot(spot);
      expect(validation.isValid, `Shopping seed ${spot.name} failed: ${validation.errors.join(', ')}`).toBe(true);
    }
  });

  it('dining_seed.json 中的每一筆資料皆為名店連鎖且符合 Schema 驗證', async () => {
    const { default: diningSeed } = await import('../../src/data/dining_seed.json');
    expect(diningSeed.length).toBeGreaterThanOrEqual(10);
    const validDiningBrands = [
      '吉野家', '松屋', 'すき家', '客美多咖啡', '一蘭拉麵',
      '一風堂', '壽司郎', '藏壽司', 'はま寿司', 'やよい軒', '大戶屋',
      '薩莉亞', 'Shake Shack'
    ];
    for (const spot of diningSeed) {
      expect(validDiningBrands).toContain(spot.brand);
      expect(spot.category).toBe('美食餐廳');
      const validation = validateSpot(spot);
      expect(validation.isValid, `Dining seed ${spot.name} failed: ${validation.errors.join(', ')}`).toBe(true);
    }
  }, 15000);

  it('convenience_seed.json 中的每一筆資料皆為三大超商且符合 Schema 驗證', async () => {
    const { default: convSeed } = await import('../../src/data/convenience_seed.json');
    expect(convSeed.length).toBeGreaterThanOrEqual(20);
    for (const spot of convSeed) {
      expect(['7-Eleven', 'FamilyMart', 'Lawson']).toContain(spot.brand);
      expect(spot.category).toBe('便利商店');
      const validation = validateSpot(spot);
      expect(validation.isValid, `Convenience seed ${spot.name} failed: ${validation.errors.join(', ')}`).toBe(true);
    }
  });

  it('新收錄 5 大品牌種子資料庫皆符合 Schema 驗證且品牌類別相符', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const loadJson = (f) => JSON.parse(fs.readFileSync(path.resolve('src/data', f), 'utf8'));
    const uniqloSeed = loadJson('uniqlo_seed.json');
    const mujiSeed = loadJson('muji_seed.json');
    const threeCoinsSeed = loadJson('3coins_seed.json');
    const loftSeed = loadJson('loft_seed.json');
    const daisoSeed = loadJson('daiso_seed.json');

    expect(uniqloSeed.length).toBeGreaterThanOrEqual(15);
    expect(mujiSeed.length).toBeGreaterThanOrEqual(15);
    expect(threeCoinsSeed.length).toBeGreaterThanOrEqual(15);
    expect(loftSeed.length).toBeGreaterThanOrEqual(15);
    expect(daisoSeed.length).toBeGreaterThanOrEqual(15);

    const checkSeed = (seed, brand, expectedSubcategory) => {
      for (const spot of seed) {
        expect(spot.brand).toBe(brand);
        expect(spot.category).toBe('購物藥妝');
        expect(spot.subcategory).toBe(expectedSubcategory);
        const validation = validateSpot(spot);
        expect(validation.isValid, `${brand} seed ${spot.name} failed: ${validation.errors.join(', ')}`).toBe(true);
      }
    };

    checkSeed(uniqloSeed, 'UNIQLO', '流行服飾');
    checkSeed(mujiSeed, '無印良品', '生活雜貨');
    checkSeed(threeCoinsSeed, '3COINS', '生活雜貨');
    checkSeed(loftSeed, 'LOFT', '生活雜貨');
    checkSeed(daisoSeed, 'DAISO', '平價百貨');
  });

  it('全部 active *_seed.json 檔案皆不可有重複 ID 且每一筆皆通過 validateSpot', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const dataDir = path.resolve('src/data');
    const seedFiles = fs.readdirSync(dataDir).filter((f) => f.endsWith('_seed.json'));
    expect(seedFiles.length).toBeGreaterThanOrEqual(20);

    for (const file of seedFiles) {
      const rows = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8'));
      expect(Array.isArray(rows), `${file} 應為陣列`).toBe(true);
      const seenIds = new Set();
      for (const spot of rows) {
        expect(spot.id, `${file} 存在缺少 ID 之紀錄: ${spot.name}`).toBeTruthy();
        expect(seenIds.has(spot.id), `${file} 發現重複 ID: ${spot.id}`).toBe(false);
        seenIds.add(spot.id);
        const validation = validateSpot(spot);
        expect(validation.isValid, `${file} ${spot.name} (${spot.id}) failed: ${validation.errors.join(', ')}`).toBe(true);
      }
    }
  }, 30000);
});
