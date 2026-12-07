import { describe, it, expect, afterEach } from 'vitest';
import {
  toJapaneseAreaName,
  isTabelogUrl,
  buildTabelogSpotSearchUrl,
  buildTabelogStationSearchUrl
} from '../../src/utils/navigation.js';
import { cleanReferenceUrl, sanitizeHttpUrl } from '../../src/utils/sanitize.js';
import {
  loadCollectionsState,
  toggleSpotInGroup,
  setCustomSpotUrl,
  encodeSharedCollection,
  decodeSharedCollection,
  exportCollectionsJson,
  mergeImportedCollectionsJson
} from '../../src/utils/collections.js';

describe('v0.3.1 Tabelog Deep Link Integration & Custom Spot Reference URL', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('1. toJapaneseAreaName 應正確將繁中縣市與地名轉為 Tabelog 可辨識之日文漢字', () => {
    expect(toJapaneseAreaName('沖繩縣')).toBe('沖縄県');
    expect(toJapaneseAreaName('福岡縣')).toBe('福岡県');
    expect(toJapaneseAreaName('愛知縣')).toBe('愛知県');
    expect(toJapaneseAreaName('澀谷站')).toBe('渋谷站');
    expect(toJapaneseAreaName('淺草')).toBe('浅草');
  });

  it('2. buildTabelogSpotSearchUrl 應輸出繁中版連結、優先日文店名、清理括號雜訊並帶入日文車站或縣市', () => {
    const spotWithStation = {
      name: '一蘭拉麵 新宿中央東口店 (Ichiran)',
      nameJa: '一蘭 新宿中央東口店 (Ichiran)',
      nearestStation: '新宿站',
      prefecture: '東京都'
    };
    const url1 = buildTabelogSpotSearchUrl(spotWithStation);
    expect(url1.startsWith('https://tabelog.com/tw/rstLst/?')).toBe(true);
    const p1 = new URL(url1).searchParams;
    expect(p1.get('sw')).toBe('一蘭 新宿中央東口店');
    expect(p1.get('sa')).toBe('新宿駅');

    const spotOkinawa = {
      name: '暖暮拉麵 那霸牧志店',
      prefecture: '沖繩縣'
    };
    const url2 = buildTabelogSpotSearchUrl(spotOkinawa);
    const p2 = new URL(url2).searchParams;
    expect(p2.get('sa')).toBe('沖縄県');
  });

  it('3. buildTabelogStationSearchUrl 應帶入評分排序 SrtT=rt，且國際機場不誤加「駅」字尾', () => {
    const shinjukuUrl = buildTabelogStationSearchUrl({ name: '新宿站' });
    const ps = new URL(shinjukuUrl).searchParams;
    expect(ps.get('sa')).toBe('新宿駅');
    expect(ps.get('SrtT')).toBe('rt');

    const hndUrl = buildTabelogStationSearchUrl({
      code: 'HND',
      name: '羽田機場',
      nameJa: '東京国際空港（羽田空港）'
    });
    const ph = new URL(hndUrl).searchParams;
    expect(ph.get('sa')).toBe('羽田空港');
    expect(ph.get('sa')).not.toContain('駅');
    expect(ph.get('SrtT')).toBe('rt');

    const nrtUrl = buildTabelogStationSearchUrl({
      code: 'NRT',
      name: '成田國際機場',
      nameJa: '成田国際空港'
    });
    expect(new URL(nrtUrl).searchParams.get('sa')).toBe('成田国際空港');
  });

  it('4. isTabelogUrl 與 sanitizeHttpUrl 應嚴格阻擋仿冒網域、XSS 與含帳密釣魚網址', () => {
    expect(isTabelogUrl('https://tabelog.com/tw/tokyo/A1304/A130401/13000001/')).toBe(true);
    expect(isTabelogUrl('https://s.tabelog.com/tokyo/A1304/A130401/13000001/')).toBe(true);
    expect(isTabelogUrl('https://evil-tabelog.com/tokyo/123')).toBe(false);
    expect(isTabelogUrl('https://tabelog.com.evil.com/tokyo/123')).toBe(false);
    expect(isTabelogUrl('javascript:alert(1)')).toBe(false);
    expect(isTabelogUrl('https://user:pass@tabelog.com/tokyo/123')).toBe(false);
    expect(sanitizeHttpUrl('https://user:pass@example.com/a')).toBe('');
  });

  it('5. cleanReferenceUrl 應自動剝除社群／廣告追蹤參數並維持合法連結', () => {
    const dirty = 'https://tabelog.com/tw/tokyo/A1304/A130401/13000001/?utm_source=ig&fbclid=abc123&igshid=xyz&SrtT=rt';
    const cleaned = cleanReferenceUrl(dirty);
    expect(cleaned).toBe('https://tabelog.com/tw/tokyo/A1304/A130401/13000001/?SrtT=rt');
    expect(cleanReferenceUrl('javascript:alert(1)')).toBe('');
  });

  it('6. setCustomSpotUrl、#share 分享與 JSON 匯出匯入應完整保留 referenceUrl 並維持向下相容', async () => {
    localStorage.clear();
    let state = loadCollectionsState();
    const gId = state.groups[0].id;

    const place = {
      id: 'ext_ramen_01',
      name: '銀座 篝 本店',
      lat: 35.6717,
      lng: 139.7615,
      address: '東京都中央区銀座6-4-12',
      prefecture: '東京都',
      region: '關東',
      isExternal: true
    };

    state = toggleSpotInGroup(state, gId, place.id, place);
    // Attach Tabelog URL with tracking param -> stripped automatically
    state = setCustomSpotUrl(
      state,
      place.id,
      'https://tabelog.com/tw/tokyo/A1301/A130101/13153231/?utm_medium=social'
    );
    expect(state.customSpots[place.id].referenceUrl).toBe(
      'https://tabelog.com/tw/tokyo/A1301/A130101/13153231/'
    );

    // Reject malicious URL without overwriting existing safe URL
    const afterBad = setCustomSpotUrl(state, place.id, 'javascript:alert(1)');
    expect(afterBad.customSpots[place.id].referenceUrl).toBe(
      'https://tabelog.com/tw/tokyo/A1301/A130101/13153231/'
    );

    // #share= round-trip preserves referenceUrl (6th tuple element)
    const token = await encodeSharedCollection(state.groups[0], ['tokyo'], state.customSpots);
    const decoded = await decodeSharedCollection(token);
    expect(decoded.customSpots[place.id].referenceUrl).toBe(
      'https://tabelog.com/tw/tokyo/A1301/A130101/13153231/'
    );

    // JSON export & import preserves referenceUrl
    const rawJson = exportCollectionsJson(state);
    localStorage.clear();
    const fresh = loadCollectionsState();
    const { state: merged } = mergeImportedCollectionsJson(fresh, rawJson);
    expect(merged.customSpots[place.id].referenceUrl).toBe(
      'https://tabelog.com/tw/tokyo/A1301/A130101/13153231/'
    );

    // Clearing referenceUrl works
    const cleared = setCustomSpotUrl(state, place.id, '');
    expect(cleared.customSpots[place.id].referenceUrl).toBe('');
  });
});
