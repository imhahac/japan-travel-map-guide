import { describe, it, expect, vi, afterEach } from 'vitest';
import { validateSpot, validateSpotsBatch } from '../../scripts/core/validator.js';
import { crawlBicCamera } from '../../scripts/scrapers/crawl_bic_camera.js';
import { crawlSukiya } from '../../scripts/scrapers/crawl_sukiya.js';
import { crawlHamaSushi } from '../../scripts/scrapers/crawl_hama.js';
import { crawlMatsuya } from '../../scripts/scrapers/crawl_matsuya.js';
import { crawlSushiro } from '../../scripts/scrapers/crawl_sushiro.js';
import { crawlKuraSushi } from '../../scripts/scrapers/crawl_kura.js';
import { crawlOotoya } from '../../scripts/scrapers/crawl_ootoya.js';
import { crawlKomeda } from '../../scripts/scrapers/crawl_komeda.js';
import { crawlYayoiken } from '../../scripts/scrapers/crawl_yayoiken.js';
import { crawlSaizeriya } from '../../scripts/scrapers/crawl_saizeriya.js';
import { crawlShakeShack } from '../../scripts/scrapers/crawl_shakeshack.js';
import { crawlMatsufuji } from '../../scripts/scrapers/crawl_matsufuji.js';
import { crawlSyabuyo } from '../../scripts/scrapers/crawl_syabuyo.js';
import { buildWendysSpots } from '../../scripts/scrapers/crawl_wendys.js';
import { buildNegishiSpots } from '../../scripts/scrapers/crawl_negishi.js';
import { buildUniqloSpots } from '../../scripts/scrapers/crawl_uniqlo.js';
import { buildMujiSpots } from '../../scripts/scrapers/crawl_muji.js';
import { build3CoinsSpots } from '../../scripts/scrapers/crawl_3coins.js';
import { buildLoftSpots } from '../../scripts/scrapers/crawl_loft.js';
import { buildDaisoSpots } from '../../scripts/scrapers/crawl_daiso.js';

describe('Nationwide Scrapers Test Suite', { timeout: 20000 }, () => {
  const sampleStations = [
    { name: '新宿', lat: 35.6909, lng: 139.7003, lines: ['JR 山手線'] },
    { name: '東京', lat: 35.6812, lng: 139.7671, lines: ['JR 山手線'] }
  ];

  it('1. Bic Camera 爬蟲應建置真實門市且通過格式驗證', () => {
    const spots = crawlBicCamera(sampleStations, { verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(40);
    const first = spots[0];
    expect(first.brand).toBe('Bic Camera');
    expect(first.category).toBe('購物藥妝');
    expect(first.subcategory).toBe('3C家電');
    const val = validateSpotsBatch(spots);
    expect(val.invalidCount).toBe(0);
  });

  it.skipIf(!process.env.RUN_LIVE_SCRAPERS)('2. すき家 (Sukiya) 爬蟲應抓取真實門市並符合 Schema', async () => {
    const spots = await crawlSukiya(sampleStations, { prefectures: ['東京都'], verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(100);
    const first = spots[0];
    expect(first.brand).toBe('すき家');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('牛丼');
    expect(validateSpot(first).isValid).toBe(true);
  });

  it.skipIf(!process.env.RUN_LIVE_SCRAPERS)('3. はま寿司 (Hama Sushi) 爬蟲應抓取真實門市並符合 Schema', async () => {
    const spots = await crawlHamaSushi(sampleStations, { prefectures: ['東京都'], verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(30);
    const first = spots[0];
    expect(first.brand).toBe('はま寿司');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('壽司');
    expect(validateSpot(first).isValid).toBe(true);
  });

  it.skipIf(!process.env.RUN_LIVE_SCRAPERS)('4. 松屋 (Matsuya) 爬蟲應自 Navitime Citrus API 獲取真實門市', async () => {
    const spots = await crawlMatsuya(sampleStations, { limit: 10, maxStores: 10, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(5);
    expect(spots.length).toBeLessThanOrEqual(10);
    const first = spots[0];
    expect(first.brand).toBe('松屋');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('牛丼');
    expect(validateSpot(first).isValid).toBe(true);
  });

  it.skipIf(!process.env.RUN_LIVE_SCRAPERS)('5. 大戶屋 (Ootoya) 爬蟲應自 Canly API 獲取真實日本門市', async () => {
    const spots = await crawlOotoya(sampleStations, { verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(300);
    const first = spots[0];
    expect(first.brand).toBe('大戶屋');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('定食');
    expect(validateSpot(first).isValid).toBe(true);
  });

  it.skipIf(!process.env.RUN_LIVE_SCRAPERS)('6. 藏壽司 (Kura Sushi) 爬蟲應自官方 data-store 獲取門市並建立坐標', async () => {
    const spots = await crawlKuraSushi(sampleStations, { maxStores: 10, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(5);
    expect(spots.length).toBeLessThanOrEqual(10);
    const first = spots[0];
    expect(first.brand).toBe('藏壽司');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('壽司');
    expect(validateSpot(first).isValid).toBe(true);
  });

  it.skipIf(!process.env.RUN_LIVE_SCRAPERS)('7. 客美多咖啡 (Komeda) 爬蟲應獲取官方經緯度與營業標籤', async () => {
    const spots = await crawlKomeda(sampleStations, { maxDetailFetch: 5, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(5);
    const first = spots[0];
    expect(first.brand).toBe('客美多咖啡');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('咖啡');
    expect(validateSpot(first).isValid).toBe(true);
  });

  it.skipIf(!process.env.RUN_LIVE_SCRAPERS)('8. やよい軒 (Yayoiken) 爬蟲應獲取經緯度與電話', async () => {
    const spots = await crawlYayoiken(sampleStations, { maxKencodes: 1, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(5);
    const first = spots[0];
    expect(first.brand).toBe('やよい軒');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('定食');
    expect(validateSpot(first).isValid).toBe(true);
  });

  it.skipIf(!process.env.RUN_LIVE_SCRAPERS)('9. 壽司郎 (Sushiro) 爬蟲應解析門市清單與經緯度', async () => {
    const spots = await crawlSushiro(sampleStations, { maxDetailFetch: 3, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(3);
    const first = spots[0];
    expect(first.brand).toBe('壽司郎');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('壽司');
    expect(validateSpot(first).isValid).toBe(true);
  });

  it.skipIf(!process.env.RUN_LIVE_SCRAPERS)('10. 薩莉亞 (Saizeriya) 爬蟲應自 Navitime Citrus API 獲取真實日本門市且符合 Schema', async () => {
    const spots = await crawlSaizeriya(sampleStations, { limit: 10, maxStores: 10, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(5);
    expect(spots.length).toBeLessThanOrEqual(10);
    const first = spots[0];
    expect(first.brand).toBe('薩莉亞');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('家庭餐廳');
    expect(validateSpot(first).isValid).toBe(true);
  });

  describe('離線 Mock 爬蟲解析器契約驗證 (Zero External Network)', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('Navitime API (松屋/薩莉亞) 離線 Mock 回應應正確組裝並通過 Schema', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({
          ok: true,
          status: 200,
          json: async () => ({
            items: [
              {
                code: '00000001',
                name: '新宿西口店',
                coord: { lat: 35.6915, lon: 139.6982 },
                address_name: '東京都新宿区西新宿1-1-1',
                phone: '03-1234-5678'
              }
            ],
            count: { total: 1 }
          })
        }))
      );
      const spots = await crawlMatsuya(sampleStations, { limit: 1, maxStores: 1, verbose: false });
      expect(spots.length).toBeGreaterThanOrEqual(1);
      expect(spots[0].brand).toBe('松屋');
      expect(validateSpot(spots[0]).isValid).toBe(true);
    });
  });

  it('11. Shake Shack 爬蟲應獲取官方門市資訊、美式漢堡子分類且符合 Schema', async () => {
    const spots = await crawlShakeShack(sampleStations, { maxStores: 5, verbose: false, forceBenchmark: true });
    expect(spots.length).toBeGreaterThanOrEqual(5);
    const first = spots[0];
    expect(first.brand).toBe('Shake Shack');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('漢堡輕食');
    expect(validateSpot(first).isValid).toBe(true);
  }, 20000);

  it('12. 六厘舎 與 舎鈴 (Matsufuji) 爬蟲應獲取官方門市資訊、拉麵子分類且符合 Schema', async () => {
    const spots = await crawlMatsufuji(sampleStations, { verbose: false, forceBenchmark: true });
    expect(spots.length).toBeGreaterThanOrEqual(80);
    
    // 應同時涵蓋六厘舎與舎鈴
    const rokurinsha = spots.filter(s => s.brand === '六厘舎');
    const sharin = spots.filter(s => s.brand === '舎鈴');
    expect(rokurinsha.length).toBeGreaterThanOrEqual(5);
    expect(sharin.length).toBeGreaterThanOrEqual(70);

    const first = spots[0];
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('拉麵');
    expect(validateSpot(first).isValid).toBe(true);

    const val = validateSpotsBatch(spots);
    expect(val.invalidCount).toBe(0);
  }, 20000);

  it('13. しゃぶ葉 (Syabuyo) 爬蟲應獲取官方門市資訊、鍋物料理子分類且符合 Schema', async () => {
    const spots = await crawlSyabuyo(sampleStations, { forceBenchmark: true, verbose: false });
    expect(spots.length).toBeGreaterThanOrEqual(5);
    const first = spots[0];
    expect(first.brand).toBe('しゃぶ葉');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('鍋物料理');
    expect(validateSpot(first).isValid).toBe(true);

    const val = validateSpotsBatch(spots);
    expect(val.invalidCount).toBe(0);
  }, 20000);

  it('14. Wendy\'s First Kitchen 爬蟲應獲取官方門市資訊、漢堡輕食子分類且符合 Schema', async () => {
    const spots = await buildWendysSpots(sampleStations, { forceBenchmark: true });
    expect(spots.length).toBeGreaterThanOrEqual(5);
    const first = spots[0];
    expect(first.brand).toBe('Wendy\'s First Kitchen');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('漢堡輕食');
    expect(validateSpot(first).isValid).toBe(true);

    const val = validateSpotsBatch(spots);
    expect(val.invalidCount).toBe(0);
  });

  it('15. ねぎし (Negishi) 爬蟲應獲取官方門市資訊、定食子分類且符合 Schema', async () => {
    const spots = await buildNegishiSpots(sampleStations, { forceBenchmark: true });
    expect(spots.length).toBeGreaterThanOrEqual(5);
    const first = spots[0];
    expect(first.brand).toBe('ねぎし');
    expect(first.category).toBe('美食餐廳');
    expect(first.subcategory).toBe('定食');
    expect(validateSpot(first).isValid).toBe(true);

    const val = validateSpotsBatch(spots);
    expect(val.invalidCount).toBe(0);
  });

  it('16. UNIQLO (優衣庫) 爬蟲應獲取官方門市、流行服飾子分類且符合 Schema', async () => {
    const spots = await buildUniqloSpots(sampleStations, { forceBenchmark: true });
    expect(spots.length).toBeGreaterThanOrEqual(15);
    const first = spots[0];
    expect(first.brand).toBe('UNIQLO');
    expect(first.category).toBe('購物藥妝');
    expect(first.subcategory).toBe('流行服飾');
    expect(validateSpot(first).isValid).toBe(true);

    const val = validateSpotsBatch(spots);
    expect(val.invalidCount).toBe(0);
  });

  it('17. 無印良品 (MUJI) 爬蟲應獲取官方門市、生活雜貨子分類且符合 Schema', async () => {
    const spots = await buildMujiSpots(sampleStations, { forceBenchmark: true });
    expect(spots.length).toBeGreaterThanOrEqual(15);
    const first = spots[0];
    expect(first.brand).toBe('無印良品');
    expect(first.category).toBe('購物藥妝');
    expect(first.subcategory).toBe('生活雜貨');
    expect(validateSpot(first).isValid).toBe(true);

    const val = validateSpotsBatch(spots);
    expect(val.invalidCount).toBe(0);
  });

  it('18. 3COINS 爬蟲應獲取官方門市、生活雜貨子分類且符合 Schema', async () => {
    const spots = await build3CoinsSpots(sampleStations, { forceBenchmark: true });
    expect(spots.length).toBeGreaterThanOrEqual(15);
    const first = spots[0];
    expect(first.brand).toBe('3COINS');
    expect(first.category).toBe('購物藥妝');
    expect(first.subcategory).toBe('生活雜貨');
    expect(validateSpot(first).isValid).toBe(true);

    const val = validateSpotsBatch(spots);
    expect(val.invalidCount).toBe(0);
  });

  it('19. LOFT (ロフト) 爬蟲應獲取官方門市、生活雜貨子分類且符合 Schema', async () => {
    const spots = await buildLoftSpots(sampleStations, { forceBenchmark: true });
    expect(spots.length).toBeGreaterThanOrEqual(15);
    const first = spots[0];
    expect(first.brand).toBe('LOFT');
    expect(first.category).toBe('購物藥妝');
    expect(first.subcategory).toBe('生活雜貨');
    expect(validateSpot(first).isValid).toBe(true);

    const val = validateSpotsBatch(spots);
    expect(val.invalidCount).toBe(0);
  });

  it('20. 大創百貨 (DAISO) 爬蟲應獲取官方門市、平價百貨子分類且符合 Schema', async () => {
    const spots = await buildDaisoSpots(sampleStations, { forceBenchmark: true });
    expect(spots.length).toBeGreaterThanOrEqual(15);
    const first = spots[0];
    expect(first.brand).toBe('DAISO');
    expect(first.category).toBe('購物藥妝');
    expect(first.subcategory).toBe('平價百貨');
    expect(validateSpot(first).isValid).toBe(true);

    const val = validateSpotsBatch(spots);
    expect(val.invalidCount).toBe(0);
  });
});
