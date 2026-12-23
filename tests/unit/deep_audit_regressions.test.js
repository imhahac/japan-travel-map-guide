import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { spotMatchesContextScene } from '../../src/utils/contextModes.js';
import { buildSpotPopupHtml } from '../../src/utils/mapMarkers.js';
import { mergeImportedCollectionsJson, exportCollectionsJson } from '../../src/utils/collectionsStorage.js';
import { isPreciseJapaneseAddress, filterRecordsByPrefectures, isPrefectureConsistent } from '../../scripts/scrapers/crawl_tabelog.js';
import airportsData from '../../src/data/airports.json';

const spots = JSON.parse(fs.readFileSync(path.resolve('src/data/spots.json'), 'utf8'));
const stations = JSON.parse(fs.readFileSync(path.resolve('src/data/station_master.json'), 'utf8'));

describe('Deep Code Review 防回歸守門測試', () => {
  it('1. 周邊生活圈地標一律不得帶有假 walkMinutes，且不得顯示「步行」字樣', () => {
    const bad = spots.filter(
      (s) => s.nearestStation === '周邊生活圈' && (s.walkMinutes !== null || String(s.stationAccess || '').includes('步行'))
    );
    expect(bad, bad.slice(0, 5).map((s) => `${s.id}:${s.walkMinutes}`).join(', ')).toHaveLength(0);
  });

  it('2. Tabelog名店不得殘留以「駅」結尾之車站中心點地址，且東京「錦福 香港美食」不可被誤殺、鮨 いとう須屬大阪府', () => {
    const ekiSpots = spots.filter((s) => s.category === 'Tabelog名店' && /駅\s*$/.test(String(s.address || '').trim()));
    expect(ekiSpots).toHaveLength(0);
    expect(isPreciseJapaneseAddress('日本、〒100-0005 東京都千代田区丸の内２丁目２ 二重橋前駅')).toBe(false);
    expect(isPreciseJapaneseAddress('日本、〒102-0073 東京都千代田区九段北１丁目９−１２')).toBe(true);

    const kinfuku = spots.find((s) => s.id === 'tabelog-13218085');
    expect(kinfuku, 'tabelog-13218085（錦福 香港美食）應保留於東京千代田區').toBeDefined();
    expect(kinfuku.prefecture).toBe('東京都');

    const ito = spots.find((s) => s.id === 'tabelog-7000924');
    expect(ito).toBeDefined();
    expect(ito.prefecture).toBe('大阪府');
  });

  it('3. 全站不得混入中國薩莉亞、廣告字串、亂碼替換字元、&nbsp 或異常電話號碼', () => {
    const chinaSaiz = spots.filter((s) => s.brand === '薩莉亞' && /(上海|蘇州|苏州|杭州|無錫|无锡|嘉興|嘉兴|常熟|南通|铺位|万象汇)/.test(s.address || ''));
    expect(chinaSaiz).toHaveLength(0);

    const dirty = spots.filter((s) =>
      /[\uFFFD]|&nbsp;|広告掲載|※.*駐車/.test(`${s.name} ${s.address} ${s.openingHours}`)
    );
    expect(dirty, dirty.slice(0, 5).map((s) => s.id).join(', ')).toHaveLength(0);

    const badPhones = spots.filter((s) => s.phone && (!/^(\+?81|0)/.test(String(s.phone).trim()) || String(s.phone).trim() === '-'));
    expect(badPhones, badPhones.slice(0, 5).map((s) => `${s.id}:${s.phone}`).join(', ')).toHaveLength(0);

    const shibuyaNegishi = spots.find((s) => s.id === 'dining-negishi----------------47');
    if (shibuyaNegishi) {
      expect(shibuyaNegishi.prefecture).toBe('東京都');
    }
  });

  it('4. 車站主檔不得殘留截斷/重複假站名（京站、橋站、上站、條站、鐵久留米站、名站）', () => {
    const banned = new Set(['京站', '橋站', '上站', '條站', '鐵久留米站', '名站', '京町田站', '大阪門真市站']);
    const badStations = stations.filter((st) => banned.has(st.name));
    expect(badStations.map((st) => st.name)).toHaveLength(0);
  });

  it('5. Super Hotel 店名不得殘留簡體或機翻錯字', () => {
    const badPattern = /[钏岛浅国鸟云汤龟仓叶樱户温东车长广关开发铁线区宫滨汉]|大洹|琦玉|本所|乘坐地|站前的/;
    const bad = spots.filter((s) => s.brand === 'Super Hotel' && badPattern.test(s.name || ''));
    expect(bad.map((s) => s.name)).toHaveLength(0);
  });

  it('6. spotMatchesContextScene 遇字串 tags 不得崩潰，buildSpotPopupHtml 不得將 null 步行顯示為 0 分', () => {
    expect(() =>
      spotMatchesContextScene({ category: '美食餐廳', tags: '24小時營業, 拉麵', openingHours: '' }, 'late_night')
    ).not.toThrow();
    expect(
      spotMatchesContextScene({ category: '美食餐廳', tags: '24小時營業, 拉麵', openingHours: '' }, 'late_night')
    ).toBe(true);

    const html = buildSpotPopupHtml({
      id: 'test-sub',
      name: '測試郊區店',
      brand: 'Super Hotel',
      category: '飯店',
      nearestStation: '周邊生活圈',
      walkMinutes: null,
      address: '静岡県富士宮市'
    });
    expect(html).not.toContain('步行 0 分');
    expect(html).not.toContain('步行 null 分');
  });

  it('7. JSON 備份匯出與匯入必須完整保留退稅收據紀錄', () => {
    const baseState = {
      version: 2,
      activeGroupId: 'default',
      groups: [{ id: 'default', name: '預設收藏', spotIds: ['toyoko-00059'], notes: {}, schedule: {}, createdAt: '2026-01-01T00:00:00.000Z' }],
      customSpots: {},
      visitedIds: []
    };
    const receipts = [
      {
        id: 'rcpt-test-1',
        storeName: '唐吉訶德 新宿店',
        platformId: 'j_taxrefund',
        date: '2026-12-22',
        taxIncludedJpy: 11000,
        taxExcludedJpy: 10000,
        estimatedNetRefundJpy: 1000,
        payoutMethod: 'card_jcb_mc',
        customsChecked: false,
        refundReceived: false
      }
    ];
    const json = exportCollectionsJson(baseState, { taxReceipts: receipts });
    const imported = mergeImportedCollectionsJson(baseState, json);
    expect(imported.importedTaxReceipts).toHaveLength(1);
    expect(imported.importedTaxReceipts[0].id).toBe('rcpt-test-1');
    expect(imported.importedTaxReceipts[0].estimatedNetRefundJpy).toBe(1000);
  });

  it('8. airports.json 全部 33 座台灣直飛機場之 cityHubStations 皆須真實存在於 station_master.json，離島無鐵道標記正確', () => {
    const stationNames = new Set(stations.map((s) => s.name));
    expect(airportsData.length).toBeGreaterThanOrEqual(25);
    const seenCodes = new Set();
    const missingHubs = [];
    for (const ap of airportsData) {
      expect(seenCodes.has(ap.code)).toBe(false);
      seenCodes.add(ap.code);
      expect(ap.lat).toBeGreaterThanOrEqual(24);
      expect(ap.lat).toBeLessThanOrEqual(46);
      expect(ap.lng).toBeGreaterThanOrEqual(122);
      expect(ap.lng).toBeLessThanOrEqual(146.5);
      for (const hub of ap.cityHubStations || []) {
        if (!stationNames.has(hub)) missingHubs.push(`${ap.code}:${hub}`);
      }
    }
    expect(missingHubs).toEqual([]);
    const isg = airportsData.find((a) => a.code === 'ISG');
    const shi = airportsData.find((a) => a.code === 'SHI');
    expect(isg?.hasRail).toBe(false);
    expect(shi?.hasRail).toBe(false);
    expect(isg?.cityHubStations).toEqual([]);
    expect(shi?.cityHubStations).toEqual([]);
  });

  it('9. filterRecordsByPrefectures 支援完整繁日異體字（県/縣、沖縄/沖繩、広島/廣島等）篩選待辦清單', () => {
    const sample = [
      { tabelogId: '1', prefecture: '沖繩縣' },
      { tabelogId: '2', prefecture: '広島県' },
      { tabelogId: '3', prefecture: '東京都' }
    ];
    expect(filterRecordsByPrefectures(sample, '沖繩縣,廣島縣').map((r) => r.tabelogId)).toEqual(['1', '2']);
    expect(filterRecordsByPrefectures(sample, '沖繩縣,広島縣').map((r) => r.tabelogId)).toEqual(['1', '2']);
    expect(filterRecordsByPrefectures(sample, '').length).toBe(3);

    // 確認 isPrefectureConsistent 正確匹配 5 大繁日異體字都道府縣
    expect(isPrefectureConsistent('沖繩縣', '日本、〒900-0015 沖縄県那覇市久茂地1-1-1')).toBe(true);
    expect(isPrefectureConsistent('靜岡縣', '日本、〒420-0852 静岡県静岡市葵区紺屋町1-1')).toBe(true);
    expect(isPrefectureConsistent('廣島縣', '日本、〒730-0031 広島県広島市中区紙屋町1-1')).toBe(true);
    expect(isPrefectureConsistent('德島縣', '日本、〒770-0831 徳島県徳島市寺島本町西1-1')).toBe(true);
    expect(isPrefectureConsistent('鹿兒島縣', '日本、〒892-0842 鹿児島県鹿児島市東千石町1-1')).toBe(true);
    expect(isPrefectureConsistent('沖繩縣', '日本、〒100-0005 東京都千代田区丸の内1-1')).toBe(false);
  });
});
