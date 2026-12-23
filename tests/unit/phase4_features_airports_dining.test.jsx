import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import {
  extractSpotFeatures,
  getContextualFeatureDefs,
  spotMatchesFeatures
} from '../../src/utils/features.js';
import { searchMapEntities } from '../../src/utils/search.js';
import { ALL_SHARD_IDS } from '../../src/utils/shards.js';
import { validateSpot } from '../../scripts/core/validator.js';
import airports from '../../src/data/airports.json';
import Navbar from '../../src/components/Navbar.jsx';

describe('Phase 4 Acceptance Tests: Contextual Features, 7 Airports & Verified Dining Seeds', () => {
  it('1. 脈絡化標籤快篩應依分類精準提供對應選項，不在 all 全域顯示誤導性標籤', () => {
    expect(getContextualFeatureDefs('all')).toHaveLength(0);
    expect(getContextualFeatureDefs('飯店').map((f) => f.id)).toEqual([
      'free_breakfast',
      'public_bath',
      'sauna',
      'late_night_ramen',
      'welcome_bar',
      'tatami',
      'parking'
    ]);
    expect(getContextualFeatureDefs('購物藥妝').map((f) => f.id)).toEqual(['tax_free', 'zero_tax_fee', '24h', 'parking']);
    expect(getContextualFeatureDefs('美食餐廳').map((f) => f.id)).toEqual(['24h']);

    const toyoko = { name: '東橫INN 新宿', tags: ['免費早餐', '附停車場'] };
    expect(extractSpotFeatures(toyoko)).toEqual(['free_breakfast', 'parking']);
    expect(spotMatchesFeatures(toyoko, ['free_breakfast'])).toBe(true);
    expect(spotMatchesFeatures(toyoko, ['free_breakfast', 'public_bath'])).toBe(false);
  });

  it('2. 日本主要國際機場與台灣直飛航點資料應完整包含合法日本座標、分片代碼與進市區接駁資訊，且可被地圖搜尋命中', () => {
    expect(airports.length).toBeGreaterThanOrEqual(7);
    expect(airports.filter((a) => a.isFeatured)).toHaveLength(7);
    const codes = airports.map((a) => a.code);
    expect(codes).toEqual(expect.arrayContaining(['NRT', 'HND', 'KIX', 'CTS', 'OKA', 'FUK', 'NGO']));

    for (const ap of airports) {
      expect(ap.lat).toBeGreaterThanOrEqual(24);
      expect(ap.lat).toBeLessThanOrEqual(46);
      expect(ap.lng).toBeGreaterThanOrEqual(122);
      expect(ap.lng).toBeLessThanOrEqual(146);
      expect(ALL_SHARD_IDS).toContain(ap.shard);
      expect(ap.transitSummary.length).toBeGreaterThan(5);
    }

    const resKix = searchMapEntities('KIX', { airports });
    expect(resKix.airports[0]?.code).toBe('KIX');

    const resOka = searchMapEntities('那霸機場', { airports });
    expect(resOka.airports[0]?.code).toBe('OKA');
  });

  it('3. Phase 4 實測爬取之 AFURI、敘敘苑、神座拉麵種子皆通過 Schema 驗證與日本座標檢查', () => {
    const seeds = [
      { file: 'afuri_seed.json', brand: 'AFURI', minCount: 10 },
      { file: 'jojoen_seed.json', brand: '敘敘苑', minCount: 40 },
      { file: 'kamukura_seed.json', brand: '神座拉麵', minCount: 80 }
    ];

    for (const { file, brand, minCount } of seeds) {
      const data = JSON.parse(fs.readFileSync(path.resolve('src/data', file), 'utf8'));
      expect(data.length).toBeGreaterThanOrEqual(minCount);
      for (const spot of data) {
        expect(spot.brand).toBe(brand);
        expect(spot.lat).toBeGreaterThanOrEqual(24);
        expect(spot.lat).toBeLessThanOrEqual(46);
        expect(spot.lng).toBeGreaterThanOrEqual(122);
        expect(spot.lng).toBeLessThanOrEqual(146);
        const v = validateSpot(spot);
        expect(v.isValid, `${brand} ${spot.name} failed: ${v.errors.join(', ')}`).toBe(true);
      }
    }
  });

  it('4. 首頁 Navbar 應清楚顯示目前版本號 v0.5.0（與 package.json 一致），供靜態部署後驗證', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
    expect(pkg.version).toBe('0.5.0');

    render(<Navbar totalSpots={14461} theme="light" onToggleTheme={() => {}} />);
    expect(screen.getByText('v0.5.0')).toBeInTheDocument();
    cleanup();
  });

  it('5. docs/ 目錄下所有 Markdown 檔名應統一為小寫且包含 changelog.md', () => {
    const docFiles = fs.readdirSync(path.resolve('docs')).filter((f) => f.endsWith('.md'));
    expect(docFiles).toContain('changelog.md');
    expect(docFiles).toContain('architecture.md');
    expect(docFiles).toContain('deployment.md');
    expect(docFiles).toContain('google_sheets_guide.md');
    for (const f of docFiles) {
      expect(f).toBe(f.toLowerCase());
    }
  });
});
