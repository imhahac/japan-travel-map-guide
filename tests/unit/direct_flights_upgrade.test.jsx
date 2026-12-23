import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import airportsData from '../../src/data/airports.json';
import { AIRPORT_EXPRESS_HUB_STATIONS } from '../../src/utils/contextModes.js';
import { searchMapEntities } from '../../src/utils/search.js';
import { isSubHubAirport } from '../../src/utils/airports.js';
import { filterRecordsByPrefectures } from '../../scripts/scrapers/crawl_tabelog.js';
import WelcomeExplorer from '../../src/components/WelcomeExplorer.jsx';
import SidebarBanners from '../../src/components/SidebarBanners.jsx';

const stations = JSON.parse(fs.readFileSync(path.resolve('src/data/station_master.json'), 'utf8'));

describe('台灣直飛日本航點城市大升級測試 (A+C + Code Review Fixes)', () => {
  it('1. recommendedStations 皆存在於 station_master.json，且 cityHubStations 無自我參照機場站及 0m 重複站', () => {
    const stationNames = new Set(stations.map((s) => s.name));
    const missing = [];
    for (const ap of airportsData) {
      for (const st of ap.recommendedStations || []) {
        if (!stationNames.has(st)) missing.push(`${ap.code}:${st}`);
      }
      expect(ap.cityHubStations || []).not.toContain('仙台空港站');
      expect(ap.cityHubStations || []).not.toContain('宮崎空港站');
    }
    expect(missing).toEqual([]);
    expect(stationNames.has('勝どき站')).toBe(false);
    expect(stationNames.has('市ヶ谷站')).toBe(false);
    expect(stationNames.has('勝鬨站')).toBe(true);
    expect(stationNames.has('市谷站')).toBe(true);
  });

  it('2. AIRPORT_EXPRESS_HUB_STATIONS 僅含真實鐵道直達樞紐且排除無門市舊字串與純巴士站', () => {
    for (const name of ['東京站', '新宿站', '澀谷站', '橫濱站', '仙台站', '神戶三宮站', '宮崎站', '博多站', '縣廳前站', '札幌站', '名古屋站']) {
      expect(AIRPORT_EXPRESS_HUB_STATIONS.has(name), `缺少鐵道直達樞紐: ${name}`).toBe(true);
    }
    for (const deadOrBusOnly of ['渋谷站', '横浜站', '福岡機場', '那覇機場', '仙台空港站', '新花巻站', '宮崎空港站', '高知站', '郡山站']) {
      expect(AIRPORT_EXPRESS_HUB_STATIONS.has(deadOrBusOnly), `不應包含死字串或純巴士站: ${deadOrBusOnly}`).toBe(false);
    }
  });

  it('3. 搜尋列支援台灣出發地與俗稱，且不誤傷「松山」「台北」「飛」', () => {
    const khhRes = searchMapEntities('高雄直飛', { airports: airportsData, limits: { airports: 10, stations: 0, brands: 0, prefectures: 0, spots: 0 } });
    expect(khhRes.airports.length).toBeGreaterThanOrEqual(5);
    expect(khhRes.airports.every((a) => a.twDepartures.includes('KHH'))).toBe(true);

    const matsuyamaRes = searchMapEntities('松山', { airports: airportsData, limits: { airports: 10, stations: 0, brands: 0, prefectures: 0, spots: 0 } });
    expect(matsuyamaRes.airports.map((a) => a.code)).toEqual(['MYJ']);

    const taipeiRes = searchMapEntities('台北', { airports: airportsData, limits: { airports: 40, stations: 0, brands: 0, prefectures: 0, spots: 0 } });
    expect(taipeiRes.airports.some((a) => a.code === 'NRT')).toBe(true);
    expect(taipeiRes.airports.some((a) => a.code === 'HND')).toBe(true);

    const flyRes = searchMapEntities('飛', { airports: airportsData, limits: { airports: 40, stations: 0, brands: 0, prefectures: 0, spots: 0 } });
    expect(flyRes.airports.length).toBe(0);

    expect(searchMapEntities('桃太郎', { airports: airportsData }).airports[0]?.code).toBe('OKJ');
    expect(searchMapEntities('阿蘇熊本', { airports: airportsData }).airports[0]?.code).toBe('KMJ');
    expect(searchMapEntities('龍馬', { airports: airportsData }).airports[0]?.code).toBe('KCZ');
  });

  it('4. WelcomeExplorer 使用 group/aria-pressed 支援台灣出發地篩選與摺疊展開 33 座航點', () => {
    const onSelectAirport = vi.fn();
    render(
      <WelcomeExplorer
        totalSpots={26196}
        stations={[]}
        airports={airportsData}
        categoryCounts={{}}
        onSelectCategory={vi.fn()}
        onSelectStation={vi.fn()}
        onSelectAirport={onSelectAirport}
        onSelectPrefecture={vi.fn()}
        onBrowseAll={vi.fn()}
      />
    );
    expect(screen.getByText('展開全部 33 座')).toBeInTheDocument();
    expect(screen.queryByText('岡山機場')).toBeNull();

    const khhBtn = screen.getByRole('button', { name: /高雄 KHH/ });
    expect(khhBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(khhBtn);
    expect(khhBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('岡山機場')).toBeInTheDocument();
    expect(screen.getByText('石垣機場')).toBeInTheDocument();
    expect(screen.queryByText('秋田機場')).toBeNull();

    fireEvent.click(screen.getByText('岡山機場'));
    expect(onSelectAirport).toHaveBeenCalledWith(expect.objectContaining({ code: 'OKJ' }));
  });

  it('5. SidebarBanners 優先讀取 metaIndex 權威統計、補齊精簡機場欄位與標示共用縣市子樞紐', () => {
    const onAirportQuickAction = vi.fn();
    const onSelectStationByName = vi.fn();
    const kmq = airportsData.find((a) => a.code === 'KMQ');
    const mockMeta = {
      prefectureCategoryCounts: {
        石川縣: { total: 42, hotel: 8, food: 20, tabelog: 3, shop: 10, cvs: 1 }
      }
    };
    const { rerender } = render(
      <SidebarBanners
        metaIndex={mockMeta}
        selectedStation={{ code: kmq.code, name: kmq.name, prefecture: kmq.prefecture }}
        combinedSpots={[]}
        onClearStation={vi.fn()}
        onSelectStationByName={onSelectStationByName}
        onAirportQuickAction={onAirportQuickAction}
      />
    );
    expect(screen.getByText('🚌 機場巴士接駁')).toBeInTheDocument();
    expect(screen.getByText(/台灣直飛：TPE \/ KHH/)).toBeInTheDocument();
    expect(screen.getByText(/Tabelog 3/)).toBeInTheDocument();
    expect(screen.getByText('加賀温泉站')).toBeInTheDocument();

    fireEvent.click(screen.getByText('🍽️ 落地第一餐 (Tabelog)'));
    expect(onAirportQuickAction).toHaveBeenCalledWith('dining', expect.objectContaining({ code: 'KMQ' }), true);
    fireEvent.click(screen.getByText('🏨 直達市區飯店'));
    expect(onAirportQuickAction).toHaveBeenCalledWith('hotel', expect.objectContaining({ code: 'KMQ' }));
    fireEvent.click(screen.getByText('加賀温泉站'));
    expect(onSelectStationByName).toHaveBeenCalledWith('加賀温泉站');

    const isg = airportsData.find((a) => a.code === 'ISG');
    expect(isSubHubAirport(isg)).toBe(true);
    rerender(
      <SidebarBanners
        metaIndex={{ prefectureCategoryCounts: { 沖繩縣: { total: 100, hotel: 10, food: 40, tabelog: 0, shop: 30, cvs: 20 } } }}
        selectedStation={isg}
        combinedSpots={[]}
        onClearStation={vi.fn()}
        onSelectStationByName={onSelectStationByName}
        onAirportQuickAction={onAirportQuickAction}
      />
    );
    expect(screen.getByText(/沖繩縣（全縣參考）收錄/)).toBeInTheDocument();
    expect(screen.getByText('Google Maps 補查')).toBeInTheDocument();
  });

  it('6. filterRecordsByPrefectures 支援日文新字體（沖縄県、静岡県、広島県、徳島県、鹿児島県）', () => {
    const sample = [
      { tabelogId: '1', prefecture: '沖繩縣' },
      { tabelogId: '2', prefecture: '靜岡縣' },
      { tabelogId: '3', prefecture: '廣島縣' },
      { tabelogId: '4', prefecture: '德島縣' },
      { tabelogId: '5', prefecture: '鹿兒島縣' },
      { tabelogId: '6', prefecture: '東京都' }
    ];
    const filtered = filterRecordsByPrefectures(sample, '沖縄県,静岡県,広島県,徳島県,鹿児島県');
    expect(filtered.map((r) => r.tabelogId)).toEqual(['1', '2', '3', '4', '5']);
  });
});
