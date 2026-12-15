import { describe, it, expect } from 'vitest';
import {
  extractTabelogId,
  parseAwardListHtml,
  parseHyakumeitenIndexHtml,
  parseHyakumeitenCategoryHtml,
  mergeAwardAndHyakumeiten,
  isPrefectureConsistent,
  isPreciseJapaneseAddress,
  geocodeTabelogRecord,
  PRIORITY_HYAKUMEITEN_SLUGS,
  resolveTargetHyakumeitenSlugs,
  mergeSeedSpotsPreservingAward
} from '../../scripts/scrapers/crawl_tabelog.js';
import { deduplicateSpots } from '../../scripts/core/dedupe.js';

describe('Tabelog Award & Hyakumeiten Scraper', () => {
  it('extracts numeric tabelogId from Tabelog URLs', () => {
    expect(extractTabelogId('https://tabelog.com/tokyo/A1307/A130701/13243463/')).toBe('13243463');
    expect(extractTabelogId('https://tabelog.com/en/okayama/A3301/A330101/33015797/')).toBe('33015797');
    expect(extractTabelogId('https://example.com/invalid')).toBe('');
  });

  it('parses The Tabelog Award HTML cards accurately', () => {
    const html = `
      <ul class="award-rstlst__list">
        <li class="award-rstlst__item js-cassette-4row">
          <a class="award-rstlst__target" href="https://tabelog.com/tokyo/A1307/A130701/13243463/">
            <p class="award-rstlst__rst-image"><img data-src="https://award-cdn.tabelog.com/thumb.jpg" /></p>
            <span class="award-rstlst__award-label is-gold"><span>GOLD</span></span>
            <div class="award-rstlst__rst-name">蒼</div>
            <div class="award-rstlst__en-name">Ao</div>
            <div class="award-rstlst__area-genre">イノベーティブ / 東京</div>
          </a>
        </li>
      </ul>
    `;
    const items = parseAwardListHtml(html);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      tabelogId: '13243463',
      nameJa: '蒼',
      nameEn: 'Ao',
      awardRank: 'Award 金賞',
      genre: 'イノベーティブ',
      prefecture: '東京都',
      imageUrl: 'https://award-cdn.tabelog.com/thumb.jpg'
    });
  });

  it('parses Hyakumeiten index and category HTML', () => {
    const indexHtml = `
      <a href="/hyakumeiten/ramen_tokyo">ラーメン TOKYO 百名店 2026</a>
      <a href="/hyakumeiten/ramen_east">ラーメン EAST 百名店 2026</a>
      <a href="/hyakumeiten/ramen_tokyo">重複連結</a>
    `;
    const cats = parseHyakumeitenIndexHtml(indexHtml);
    expect(cats).toHaveLength(2);
    expect(cats[0].slug).toBe('ramen_tokyo');

    const catHtml = `
      <div class="hyakumeiten-shop__item">
        <a class="hyakumeiten-shop__target" href="https://tabelog.com/chiba/A1201/A120101/12000123/">
          <div class="hyakumeiten-shop__img"><img data-src="https://award-cdn.tabelog.com/ramen.jpg" /></div>
          <div class="hyakumeiten-shop__name">中華蕎麦 とみ田</div>
          <div class="hyakumeiten-shop__area">千葉県 松戸駅</div>
        </a>
      </div>
    `;
    const shops = parseHyakumeitenCategoryHtml(catHtml, 'EAST', 'ramen_east');
    expect(shops).toHaveLength(1);
    expect(shops[0]).toMatchObject({
      tabelogId: '12000123',
      nameJa: '中華蕎麦 とみ田',
      prefecture: '千葉縣',
      hyakuGenre: '拉麵'
    });
  });

  it('merges Award and Hyakumeiten by tabelogId keeping Award rank priority', () => {
    const merged = mergeAwardAndHyakumeiten(
      [
        {
          tabelogId: '13243463',
          tabelogUrl: 'https://tabelog.com/tokyo/A1307/A130701/13243463/',
          nameJa: '蒼',
          nameEn: 'Ao',
          awardRank: 'Award 金賞',
          genre: 'イノベーティブ',
          prefecture: '東京都',
          areaText: '東京'
        }
      ],
      [
        {
          tabelogId: '13243463',
          tabelogUrl: 'https://tabelog.com/tokyo/A1307/A130701/13243463/',
          nameJa: '蒼',
          prefecture: '東京都',
          areaText: '東京都 六本木駅',
          hyakuGenre: 'フレンチ TOKYO'
        },
        {
          tabelogId: '12000123',
          tabelogUrl: 'https://tabelog.com/chiba/A1201/A120101/12000123/',
          nameJa: '中華蕎麦 とみ田',
          prefecture: '千葉縣',
          areaText: '千葉県 松戸駅',
          hyakuGenre: 'ラーメン EAST'
        }
      ]
    );

    expect(merged).toHaveLength(2);
    expect(merged[0].subcategory).toBe('Award 金賞');
    expect(merged[0].tags).toContain('兼獲百名店');
    expect(merged[0].tags).toContain('百名店・フレンチ TOKYO');
    expect(merged[1].subcategory).toBe('百名店');
  });

  it('validates prefecture consistency, address precision, and uses cache cleanly', async () => {
    expect(isPrefectureConsistent('東京都', '日本、〒106-0032 東京都港区六本木')).toBe(true);
    expect(isPrefectureConsistent('東京都', '日本、〒530-0001 大阪府大阪市北区')).toBe(false);
    expect(isPreciseJapaneseAddress('日本、愛知県')).toBe(false);
    expect(isPreciseJapaneseAddress('日本、〒110-0002 東京都台東区上野桜木')).toBe(false);
    expect(isPreciseJapaneseAddress('日本、〒106-0031 東京都港区西麻布３丁目２１−３')).toBe(true);
    expect(isPreciseJapaneseAddress('麻布台ヒルズ ガーデンプラザA, 2F, ５丁目-８-1 虎ノ門 港区 東京都 105-0001 日本')).toBe(true);

    const cache = {
      '13243463': { lat: 35.664, lng: 139.729, address: '日本、〒106-0031 東京都港区西麻布３丁目２１−３' }
    };
    const res = await geocodeTabelogRecord({ tabelogId: '13243463', nameJa: '蒼', prefecture: '東京都' }, cache);
    expect(res.status).toBe('cached');
    expect(res.geo.lat).toBe(35.664);

    // Quota error detection should return quota_exceeded without poisoning cache
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({ success: false, error: 'Exception: 單日叫用下列服務的次數過多：geocode。' })
    });
    try {
      const qRes = await geocodeTabelogRecord(
        { tabelogId: '99999999', nameJa: 'テスト', prefecture: '東京都' },
        {},
        { gasWebhookUrl: 'https://example.com/gas', webhookSecret: 'sec' }
      );
      expect(qRes.status).toBe('quota_exceeded');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('keeps multiple Tabelog spots in the same building when proximityThresholdMeters is 0', () => {
    const spots = [
      { id: 'tabelog-100001', name: 'A店', category: 'Tabelog名店', brand: '百名店', lat: 35.6812, lng: 139.7671 },
      { id: 'tabelog-100002', name: 'B店', category: 'Tabelog名店', brand: '百名店', lat: 35.6812, lng: 139.7671 }
    ];
    const { uniqueSpots } = deduplicateSpots(spots, { proximityThresholdMeters: 0 });
    expect(uniqueSpots).toHaveLength(2);
  });

  it('resolves priority preset (33 pages) and group prefixes cleanly', () => {
    expect(PRIORITY_HYAKUMEITEN_SLUGS).toHaveLength(33);
    const presetSlugs = resolveTargetHyakumeitenSlugs({ preset: 'selected' });
    expect(presetSlugs).toHaveLength(33);
    expect(presetSlugs).toContain('yakitori_east');
    expect(presetSlugs).toContain('tonkatsu');

    const groupSlugs = resolveTargetHyakumeitenSlugs({ groups: 'yakitori,unagi', slugs: 'kissaten' });
    expect(groupSlugs).toEqual(['yakitori_east', 'yakitori_west', 'unagi', 'kissaten']);
  });

  it('preserves existing Award rank when incoming partial Hyakumeiten run overlaps same store', () => {
    const existing = [
      { id: 'tabelog-13243463', subcategory: 'Award 金賞', brand: 'Award 金賞', tags: 'Award 金賞, イノベーティブ' }
    ];
    const incoming = [
      { id: 'tabelog-13243463', subcategory: '百名店', brand: '百名店', tags: '百名店, 百名店・燒肉・肉料理' }
    ];
    const merged = mergeSeedSpotsPreservingAward(existing, incoming);
    expect(merged).toHaveLength(1);
    expect(merged[0].subcategory).toBe('Award 金賞');
    expect(merged[0].tags).toContain('兼獲百名店');
    expect(merged[0].tags).toContain('百名店・燒肉・肉料理');
  });
});
