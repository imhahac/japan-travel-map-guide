import { describe, it, expect } from 'vitest';
import { parseSmartTravelQuery } from '../../src/utils/smartQueryParser.js';
import { resolveColloquialAlias, isWithinEditDistance } from '../../src/utils/searchAliases.js';
import { searchMapEntities } from '../../src/utils/search.js';

const MOCK_STATIONS = [
  { name: '新宿站', prefecture: '東京都', lat: 35.6896, lng: 139.7004 },
  { name: '京都站', prefecture: '京都府', lat: 34.9858, lng: 135.7588 },
  { name: '博多站', prefecture: '福岡縣', lat: 33.5902, lng: 130.4207 },
  { name: '淺草站', prefecture: '東京都', lat: 35.7119, lng: 139.7982 },
  { name: '難波站', prefecture: '大阪府', lat: 34.6629, lng: 135.5008 }
];

describe('好搜尋：自然語言意圖解析與台灣口語同義詞', () => {
  it('解析「新宿 晚上11點 還開 拉麵」為結構化條件', () => {
    const res = parseSmartTravelQuery('新宿 晚上11點 還開 拉麵', { stations: MOCK_STATIONS });
    expect(res.isSmart).toBe(true);
    expect(res.station?.name).toBe('新宿站');
    expect(res.targetHourJst).toBe(23);
    expect(res.openNow).toBe(true);
    expect(res.cuisine).toBe('拉麵');
    expect(res.contextScene).toBe('late_night');
    expect(res.remainingQuery).toBe('');
  });

  it('解析「京都站 免稅 藥妝」與「博多 走路3分 飯店」', () => {
    const q1 = parseSmartTravelQuery('京都站 免稅 藥妝', { stations: MOCK_STATIONS });
    expect(q1.isSmart).toBe(true);
    expect(q1.station?.name).toBe('京都站');
    expect(q1.category).toBe('購物藥妝');
    expect(q1.features).toContain('tax_free');

    const q2 = parseSmartTravelQuery('博多 走路3分 飯店', { stations: MOCK_STATIONS });
    expect(q2.isSmart).toBe(true);
    expect(q2.station?.name).toBe('博多站');
    expect(q2.category).toBe('飯店');
    expect(q2.walkMaxMinutes).toBe(3);
  });

  it('解析「下雨 難波 吃飯」與「全家 淺草 24小時」', () => {
    const q1 = parseSmartTravelQuery('下雨 難波 吃飯', { stations: MOCK_STATIONS });
    expect(q1.isSmart).toBe(true);
    expect(q1.contextScene).toBe('rainy_indoor');
    expect(q1.station?.name).toBe('難波站');
    expect(q1.category).toBe('美食餐廳');

    const q2 = parseSmartTravelQuery('全家 淺草 24小時', { stations: MOCK_STATIONS });
    expect(q2.isSmart).toBe(true);
    expect(q2.brand).toBe('FamilyMart');
    expect(q2.station?.name).toBe('淺草站');
    expect(q2.features).toContain('24h');
  });

  it('一般單一店名不應誤判為自然語言意圖查詢', () => {
    const res = parseSmartTravelQuery('一蘭', { stations: MOCK_STATIONS });
    expect(res.isSmart).toBe(false);
  });

  it('台灣旅客口語同義詞與輕量模糊容錯', () => {
    expect(resolveColloquialAlias('小七')).toBe('7-eleven');
    expect(resolveColloquialAlias('全家')).toBe('familymart');
    expect(resolveColloquialAlias('勞森')).toBe('lawson');
    expect(resolveColloquialAlias('驚安殿堂')).toBe('唐吉訶德');
    expect(isWithinEditDistance('familymart', 'famlymart', 1)).toBe(true);
    expect(isWithinEditDistance('familymart', 'totallydifferent', 1)).toBe(false);

    const mockSpots = [
      { id: 's1', name: 'Lawson 新宿店', brand: 'Lawson', category: '便利商店', lat: 35.69, lng: 139.7 },
      { id: 's2', name: '唐吉訶德 新宿歌舞伎町店', brand: '唐吉訶德', category: '購物藥妝', lat: 35.69, lng: 139.7 }
    ];
    expect(searchMapEntities('勞森', { spots: mockSpots }).spots[0]?.id).toBe('s1');
    expect(searchMapEntities('驚安殿堂', { spots: mockSpots }).spots[0]?.id).toBe('s2');
  });
});
