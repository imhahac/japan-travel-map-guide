import { describe, it, expect } from 'vitest';
import { crawlBlueBottle } from '../../scripts/scrapers/crawl_bluebottle.js';
import { crawlTenya } from '../../scripts/scrapers/crawl_tenya.js';
import { crawlNakau } from '../../scripts/scrapers/crawl_nakau.js';
import { crawlHanamaru } from '../../scripts/scrapers/crawl_hanamaru.js';
import { crawlMarugame } from '../../scripts/scrapers/crawl_marugame.js';
import { SUBCATEGORIES_MAP, BRANDS_REGISTRY } from '../../src/constants/taxonomy.js';
import sampleStations from '../fixtures/sample_station.json';

describe('New Brand Scrapers (BlueBottle, Tenya, Nakau, Hanamaru, Marugame)', () => {
  it('taxonomy 應包含 烏龍麵 與 天丼・炸物 子分類及 5 個新品牌', () => {
    const foodSubs = SUBCATEGORIES_MAP['美食餐廳'].map((s) => s.id);
    expect(foodSubs).toContain('烏龍麵');
    expect(foodSubs).toContain('天丼・炸物');

    const brandIds = new Set(BRANDS_REGISTRY.map((b) => b.id));
    ['藍瓶咖啡', '天丼てんや', 'なか卯', 'はなまるうどん', '丸亀製麺'].forEach((id) => {
      expect(brandIds.has(id)).toBe(true);
    });
  });

  it('crawlBlueBottle 應回傳有效藍瓶咖啡門市與 咖啡 子分類', async () => {
    const spots = await crawlBlueBottle(sampleStations, { forceBenchmark: true, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(3);
    expect(spots[0].brand).toBe('藍瓶咖啡');
    expect(spots[0].subcategory).toBe('咖啡');
  });

  it('crawlTenya 應回傳有效天丼てんや門市與 天丼・炸物 子分類', async () => {
    const spots = await crawlTenya(sampleStations, { forceBenchmark: true, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(2);
    expect(spots[0].brand).toBe('天丼てんや');
    expect(spots[0].subcategory).toBe('天丼・炸物');
  });

  it('crawlNakau 應回傳有效なか卯門市與 牛丼 子分類', async () => {
    const spots = await crawlNakau(sampleStations, { forceBenchmark: true, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(2);
    expect(spots[0].brand).toBe('なか卯');
    expect(spots[0].subcategory).toBe('牛丼');
  });

  it('crawlHanamaru 與 crawlMarugame 應回傳有效 烏龍麵 子分類門市', async () => {
    const hanamaru = await crawlHanamaru(sampleStations, { forceBenchmark: true, verbose: false });
    const marugame = await crawlMarugame(sampleStations, { forceBenchmark: true, verbose: false });
    expect(hanamaru.length).toBeGreaterThanOrEqual(2);
    expect(hanamaru[0].subcategory).toBe('烏龍麵');
    expect(marugame.length).toBeGreaterThanOrEqual(2);
    expect(marugame[0].subcategory).toBe('烏龍麵');
  });
});
