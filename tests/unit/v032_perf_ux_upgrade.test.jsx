import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { hydrateSearchLiteData } from '../../src/utils/dataLoader.js';
import { parseFilterUrlParams, buildFilterUrlSearch } from '../../src/utils/urlState.js';
import TaxiAddressModal from '../../src/components/TaxiAddressModal.jsx';

describe('v0.3.2 Performance, URL Sync & Taxi Address Card Tests', () => {
  afterEach(() => {
    cleanup();
  });

  it('1. hydrateSearchLiteData 應同時向下相容 v1 原始陣列與 v2 字典壓縮格式', () => {
    const v1 = [
      ['toyoko-1', '東橫INN 新宿', '東横INN 新宿', '東橫INN', '飯店', '東京都', '新宿站', 3, 35.69, 139.7, 'tokyo']
    ];
    const res1 = hydrateSearchLiteData(v1);
    expect(res1).toHaveLength(1);
    expect(res1[0].brand).toBe('東橫INN');
    expect(res1[0].shard).toBe('tokyo');

    const v2 = {
      v: 2,
      d: {
        b: ['東橫INN'],
        c: ['飯店'],
        p: ['東京都'],
        st: ['新宿站'],
        sh: ['tokyo']
      },
      r: [['toyoko-1', '東橫INN 新宿', '', 0, 0, 0, 0, 3, 35.69, 139.7, 0]]
    };
    const res2 = hydrateSearchLiteData(v2);
    expect(res2).toHaveLength(1);
    expect(res2[0].nameJa).toBe('東橫INN 新宿');
    expect(res2[0].brand).toBe('東橫INN');
    expect(res2[0].prefecture).toBe('東京都');
    expect(res2[0].shard).toBe('tokyo');
  });

  it('2. public/data/search_lite.json 應為 v2 字典格式且維持高壓縮比 (< 130 bytes/spot)', () => {
    const filePath = path.resolve('public/data/search_lite.json');
    const sizeBytes = fs.statSync(filePath).size;
    const sizeKB = sizeBytes / 1024;
    // 收錄成長至 ~30,000 筆地標，總體積上限調整為 4000 KB（單筆仍維持 < 130 bytes/spot 高壓縮比）
    expect(sizeKB).toBeLessThan(4000);

    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    expect(raw.v).toBe(2);
    expect(Array.isArray(raw.r)).toBe(true);
    expect(raw.r.length).toBeGreaterThan(14000);
    expect(sizeBytes / raw.r.length).toBeLessThan(130);
  });

  it('3. parseFilterUrlParams 與 buildFilterUrlSearch 應執行白名單驗證並讓 #share= 優先', () => {
    // #share= takes precedence
    expect(parseFilterUrlParams('?station=新宿站&cat=飯店', '#share=z.abc')).toBeNull();

    // Valid params parsed cleanly, invalid category/region/walk rejected
    const parsed = parseFilterUrlParams(
      '?station=新宿站&cat=飯店&brand=東橫INN&region=惡意區域&walk=5&q=歌舞伎町'
    );
    expect(parsed).toEqual({
      station: '新宿站',
      category: '飯店',
      brand: '東橫INN',
      walkFilter: '5',
      searchQuery: '歌舞伎町'
    });

    // Round-trip serialization omits default values
    const qs = buildFilterUrlSearch({
      selectedCategory: '飯店',
      selectedBrand: '東橫INN',
      selectedStation: { name: '新宿站' },
      selectedRegion: '全部地區',
      selectedPrefecture: '全部都道府縣',
      walkFilter: 'all'
    });
    expect(qs).toContain('cat=');
    expect(qs).toContain('brand=');
    expect(qs).toContain('station=');
    expect(qs).not.toContain('region=');
    expect(buildFilterUrlSearch({})).toBe('');
  });

  it('4. TaxiAddressModal 應呈現高對比日文店名、郵遞區號、地址與禮貌用語，並支援 Escape 關閉', () => {
    const onClose = vi.fn();
    render(
      <TaxiAddressModal
        spot={{
          name: '東橫INN 新宿歌舞伎町',
          nameJa: '東横INN新宿歌舞伎町',
          address: '〒160-0021 東京都新宿区歌舞伎町2-20-15',
          nearestStation: '東新宿站',
          walkMinutes: 4
        }}
        onClose={onClose}
      />
    );

    expect(screen.getByText(/すみません、こちらまでお願いします/)).toBeInTheDocument();
    expect(screen.getByText('東横INN新宿歌舞伎町')).toBeInTheDocument();
    expect(screen.getByText('〒160-0021')).toBeInTheDocument();
    expect(screen.getByText(/東京都新宿区歌舞伎町2-20-15/)).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('5. mapGeoJson 應正確將 spots 轉為 [lng, lat] GeoJSON FeatureCollection（取代舊 Leaflet 全域掛載）', async () => {
    const { spotsToGeoJson } = await import('../../src/utils/mapGeoJson.js');
    const fc = spotsToGeoJson([{ id: 's1', name: '東橫INN', brand: '東橫INN', lat: 35.68, lng: 139.76 }]);
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].geometry.coordinates).toEqual([139.76, 35.68]);
  });
});
