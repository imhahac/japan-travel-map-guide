import { describe, it, expect } from 'vitest';
import { crawlMichelin } from '../../scripts/scrapers/crawl_michelin.js';
import { CATEGORIES, SUBCATEGORIES_MAP, BRANDS_REGISTRY, determineSubcategory } from '../../src/constants/taxonomy.js';
import { getSpotPinColor } from '../../src/utils/mapGeoJson.js';
import { parseFilterUrlParams } from '../../src/utils/urlState.js';

describe('米其林餐廳 (MICHELIN Guide Japan) 爬蟲與分類整合測試', () => {
  it('crawlMichelin 基準資料應正確建置並通過 Schema 驗證', async () => {
    const spots = await crawlMichelin([], { forceBenchmark: true, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(2);
    for (const s of spots) {
      expect(s.category).toBe('米其林餐廳');
      expect(['米其林三星', '米其林二星', '米其林一星', '必比登推介', '米其林入選']).toContain(s.subcategory);
      expect(s.lat).toBeGreaterThanOrEqual(24);
      expect(s.lng).toBeGreaterThanOrEqual(122);
    }
  });

  it('taxonomy、mapGeoJson 與 urlState 應完整支援米其林餐廳與 5 種星級子分類', () => {
    expect(CATEGORIES.some(c => c.id === '米其林餐廳')).toBe(true);
    expect(SUBCATEGORIES_MAP['米其林餐廳'].map(s => s.id)).toEqual([
      'all',
      '米其林三星',
      '米其林二星',
      '米其林一星',
      '必比登推介',
      '米其林入選'
    ]);
    expect(BRANDS_REGISTRY.some(b => b.id === '米其林三星' && b.category === '米其林餐廳')).toBe(true);
    expect(determineSubcategory('米其林餐廳', '必比登推介')).toBe('必比登推介');
    expect(getSpotPinColor({ category: '米其林餐廳', brand: '米其林三星' })).toBe('#b45309');

    const parsed = parseFilterUrlParams('?cat=米其林餐廳&sub=米其林一星');
    expect(parsed.category).toBe('米其林餐廳');
    expect(parsed.subcategory).toBe('米其林一星');
  });
});
