import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import {
  normalizeSearchText,
  normalizePrefecture,
  normalizeRegion,
  matchesSpotQuery,
  searchMapEntities
} from '../../src/utils/search.js';
import MapSearchBar from '../../src/components/MapSearchBar.jsx';

describe('Map Search Engine (src/utils/search.js)', () => {
  const sampleStations = [
    { name: '新宿站', prefecture: '東京都', region: '關東', line: 'JR山手線', lat: 35.6896, lng: 139.7004, count: 116 },
    { name: '淺草站', prefecture: '東京都', region: '關東', line: '東京メトロ銀座線', lat: 35.7119, lng: 139.7982, count: 42 },
    { name: '京都站', prefecture: '京都府', region: '近畿', line: 'JR東海道新幹線', lat: 34.9858, lng: 135.7588, count: 65 }
  ];

  const sampleSpots = [
    {
      id: 'ichiran-asakusa',
      name: '一蘭拉麵 浅草店',
      nameJa: '一蘭 浅草店',
      brand: '一蘭拉麵',
      category: '美食餐廳',
      subcategory: '拉麵',
      prefecture: '東京都',
      region: '關東',
      nearestStation: '淺草站',
      address: '東京都台東区浅草1-1-16',
      lat: 35.7118,
      lng: 139.7975,
      walkMinutes: 2,
      tags: ['24小時', '豚骨拉麵']
    },
    {
      id: 'apa-kodenmacho',
      name: 'アパホテル〈小伝馬町駅前〉',
      nameJa: 'APA Hotel Kodenmacho Ekimae',
      brand: 'APA飯店',
      category: '飯店',
      subcategory: '商務飯店',
      prefecture: '東京都',
      region: '關東',
      nearestStation: '小傳馬町站',
      address: '東京都中央区日本橋大伝馬町14-20',
      lat: 35.6909,
      lng: 139.7806,
      walkMinutes: 2,
      tags: ['站前', '商務旅館']
    },
    {
      id: 'donki-shinjuku',
      name: '唐吉訶德 新宿歌舞伎町店',
      nameJa: 'ドン・キホーテ 新宿歌舞伎町店',
      brand: '唐吉訶德',
      category: '購物藥妝',
      subcategory: '藥妝量販',
      prefecture: '東京都',
      region: '關東',
      nearestStation: '新宿站',
      address: '東京都新宿区歌舞伎町1-16-5',
      lat: 35.6940,
      lng: 139.7010,
      walkMinutes: 4,
      tags: ['免稅', '24小時營業']
    },
    {
      id: 'ichiran-naha',
      name: '一蘭拉麵 那霸國際通店',
      nameJa: '一蘭 那覇国際通り店',
      brand: '一蘭拉麵',
      category: '美食餐廳',
      subcategory: '拉麵',
      prefecture: '沖繩縣',
      region: '九州・沖繩',
      nearestStation: '牧志站',
      address: '沖縄県那覇市牧志1-2-24',
      lat: 26.2165,
      lng: 127.6888,
      walkMinutes: 3,
      tags: ['拉麵']
    }
  ];

  it('normalizeSearchText 應正確標準化繁體中文與日文漢字變體及全形字元', () => {
    expect(normalizeSearchText('浅草駅')).toBe(normalizeSearchText('淺草站'));
    expect(normalizeSearchText('渋谷')).toBe(normalizeSearchText('澀谷'));
    expect(normalizeSearchText('小伝馬町')).toBe(normalizeSearchText('小傳馬町'));
    expect(normalizeSearchText('ＡＰＡ　Ｈｏｔｅｌ')).toBe('apa hotel');
  });

  it('matchesSpotQuery 應支援繁中搜尋日文店名與多關鍵字組合', () => {
    expect(matchesSpotQuery(sampleSpots[0], '淺草 一蘭')).toBe(true);
    expect(matchesSpotQuery(sampleSpots[1], '小傳馬町 APA')).toBe(true);
    expect(matchesSpotQuery(sampleSpots[2], '歌舞伎町 免稅')).toBe(true);
    expect(matchesSpotQuery(sampleSpots[0], '大阪 一蘭')).toBe(false);
  });

  it('searchMapEntities 應同時搜尋車站、品牌、都道府縣與地標，並優先排序視野內地標', () => {
    const tokyoViewport = {
      north: 35.75,
      south: 35.65,
      east: 139.85,
      west: 139.65
    };

    const res = searchMapEntities('一蘭', {
      stations: sampleStations,
      spots: sampleSpots,
      mapViewport: tokyoViewport
    });

    expect(res.totalSpotMatches).toBe(2);
    expect(res.spots[0].id).toBe('ichiran-asakusa');
    expect(res.spots[0]._inView).toBe(true);
    expect(res.brands.some((b) => b.id === '一蘭拉麵')).toBe(true);
  });

  it('searchMapEntities 搜尋「京都」應同時回傳京都站與京都府', () => {
    const res = searchMapEntities('京都', {
      stations: sampleStations,
      spots: sampleSpots
    });

    expect(res.stations.some((s) => s.name === '京都站')).toBe(true);
    expect(res.prefectures.some((p) => p.name === '京都府')).toBe(true);
  });

  it('normalizePrefecture 與 normalizeRegion 應將 kyushu / 沖縄県 / 關西 / 中部 等異名標準化，確保那霸東橫INN可被正確篩選', () => {
    expect(normalizePrefecture('沖縄県')).toBe('沖繩縣');
    expect(normalizePrefecture('沖縄縣')).toBe('沖繩縣');
    expect(normalizePrefecture('福岡県')).toBe('福岡縣');
    expect(normalizePrefecture('神奈川県')).toBe('神奈川縣');

    expect(normalizeRegion('kyushu', '沖繩縣')).toBe('九州・沖繩');
    expect(normalizeRegion('cyugoku', '廣島縣')).toBe('中國・四國');
    expect(normalizeRegion('關西', '大阪府')).toBe('近畿');
    expect(normalizeRegion('中部', '愛知縣')).toBe('東海・甲信越・北陸');
  });
});

describe('MapSearchBar Component Integration', () => {
  const stations = [
    { name: '新宿站', prefecture: '東京都', region: '關東', line: 'JR山手線', lat: 35.6896, lng: 139.7004, count: 116 }
  ];
  const spots = [
    {
      id: 'donki-shinjuku',
      name: '唐吉訶德 新宿歌舞伎町店',
      brand: '唐吉訶德',
      category: '購物藥妝',
      prefecture: '東京都',
      nearestStation: '新宿站',
      walkMinutes: 4,
      lat: 35.694,
      lng: 139.701
    }
  ];

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('聚焦空白搜尋框時應顯示熱門搜尋建議，且快速分類晶片應可點擊切換', () => {
    const onQuickCategoryToggle = vi.fn();
    render(
      <MapSearchBar
        stations={stations}
        spots={spots}
        onQuickCategoryToggle={onQuickCategoryToggle}
      />
    );

    // 點擊地圖快速分類晶片
    fireEvent.click(screen.getByText('在地美食'));
    expect(onQuickCategoryToggle).toHaveBeenCalledWith('美食餐廳');

    // 聚焦搜尋框顯示熱門建議
    const input = screen.getByLabelText('搜尋地圖地標、車站、品牌或地區');
    fireEvent.focus(input);
    expect(screen.getByText('熱門搜尋建議')).toBeInTheDocument();
  });

  it('輸入關鍵字後應顯示分組搜尋結果，點擊車站或地標應觸發對應回呼', async () => {
    vi.useFakeTimers();
    const onSelectStation = vi.fn();
    const onSelectSpot = vi.fn();
    const onSubmitKeyword = vi.fn();

    render(
      <MapSearchBar
        stations={stations}
        spots={spots}
        onSelectStation={onSelectStation}
        onSelectSpot={onSelectSpot}
        onSubmitKeyword={onSubmitKeyword}
      />
    );

    const input = screen.getByLabelText('搜尋地圖地標、車站、品牌或地區');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '新宿' } });

    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(screen.getByText('樞紐車站')).toBeInTheDocument();
    expect(screen.getByText('地標與門市')).toBeInTheDocument();
    expect(screen.getByText('唐吉訶德 新宿歌舞伎町店')).toBeInTheDocument();

    // 點擊地標
    fireEvent.click(screen.getByText('唐吉訶德 新宿歌舞伎町店'));
    expect(onSelectSpot).toHaveBeenCalledWith(expect.objectContaining({ id: 'donki-shinjuku' }));

    vi.useRealTimers();
  });

  it('按下 Enter 應送出關鍵字全文搜尋', () => {
    const onSubmitKeyword = vi.fn();
    render(
      <MapSearchBar
        stations={stations}
        spots={spots}
        onSubmitKeyword={onSubmitKeyword}
      />
    );

    const input = screen.getByLabelText('搜尋地圖地標、車站、品牌或地區');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '歌舞伎町' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSubmitKeyword).toHaveBeenCalledWith('歌舞伎町');
  });
});
