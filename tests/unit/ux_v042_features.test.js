import { describe, it, expect } from 'vitest';
import {
  parseFilterUrlParams,
  buildFilterUrlSearch,
} from '../../src/utils/urlState.js';
import {
  loadCollectionsState,
  toggleVisitedSpot,
  optimizeGroupRouteOrder,
  exportGroupToCsv,
  exportGroupToKml,
  mergeImportedCollectionsJson,
} from '../../src/utils/collections.js';

describe('v0.4.2 URL Deep Link (?spot=)', () => {
  it('parses valid ?spot= parameter and ignores invalid ones', () => {
    const valid = parseFilterUrlParams('?cat=%E7%BE%8E%E9%A3%9F%E9%A4%90%E5%BB%B3&spot=ichiran-shibuya_01', '');
    expect(valid.spotId).toBe('ichiran-shibuya_01');
    expect(valid.category).toBe('美食餐廳');

    const invalidScript = parseFilterUrlParams('?spot=%3Cscript%3Ealert(1)%3C/script%3E', '');
    expect(invalidScript).toBeNull();

    const tooShort = parseFilterUrlParams('?spot=a', '');
    expect(tooShort).toBeNull();
  });

  it('serializes selectedSpotId into URL search query', () => {
    const qs = buildFilterUrlSearch({
      selectedCategory: '美食餐廳',
      selectedSpotId: 'spot_123',
    });
    const params = new URLSearchParams(qs);
    expect(params.get('spot')).toBe('spot_123');
    expect(params.get('cat')).toBe('美食餐廳');

    const qsEmpty = buildFilterUrlSearch({ selectedCategory: 'all', selectedSpotId: '' });
    expect(qsEmpty).toBe('');
  });
});

describe('v0.4.2 Visited Check-in & Collections Merge', () => {
  it('toggles visitedIds cleanly without mutating original state', () => {
    const s0 = loadCollectionsState();
    expect(s0.visitedIds).toEqual([]);

    const s1 = toggleVisitedSpot(s0, 'spot-a');
    expect(s1.visitedIds).toEqual(['spot-a']);
    expect(s0.visitedIds).toEqual([]);

    const s2 = toggleVisitedSpot(s1, 'spot-b');
    expect(s2.visitedIds).toEqual(['spot-a', 'spot-b']);

    const s3 = toggleVisitedSpot(s2, 'spot-a');
    expect(s3.visitedIds).toEqual(['spot-b']);
  });

  it('merges visitedIds using Set union on JSON import', () => {
    const base = {
      ...loadCollectionsState(),
      visitedIds: ['spot-1', 'spot-2'],
    };
    const payload = JSON.stringify({
      version: 2,
      activeGroupId: 'default',
      groups: [{ id: 'default', name: '預設收藏', spotIds: ['spot-2', 'spot-3'] }],
      visitedIds: ['spot-2', 'spot-4'],
    });
    const merged = mergeImportedCollectionsJson(base, payload);
    expect(merged.state.visitedIds).toEqual(['spot-1', 'spot-2', 'spot-4']);
  });
});

describe('v0.4.2 Route Optimization (Nearest-Neighbor)', () => {
  const spotsById = new Map([
    ['s1', { id: 's1', name: 'Start Shinjuku', lat: 35.69, lng: 139.70 }],
    ['s2', { id: 's2', name: 'Far Odaiba', lat: 35.62, lng: 139.77 }],
    ['s3', { id: 's3', name: 'Near Shibuya', lat: 35.66, lng: 139.70 }],
    ['s4', { id: 's4', name: 'Mid Ginza', lat: 35.67, lng: 139.76 }],
  ]);

  it('reorders spots greedily by nearest neighbor from first spot or startPoint', () => {
    const state = {
      ...loadCollectionsState(),
      groups: [{ id: 'g1', name: 'Tokyo Day 1', spotIds: ['s1', 's2', 's3', 's4'] }],
    };
    const optimized = optimizeGroupRouteOrder(state, 'g1', spotsById);
    // Starting at s1 (35.69, 139.70): nearest is s3 (35.66, 139.70), then s4 (35.67, 139.76), then s2 (35.62, 139.77)
    expect(optimized.groups[0].spotIds).toEqual(['s1', 's3', 's4', 's2']);
  });

  it('keeps missing spots (not in spotsById) at the end safely', () => {
    const state = {
      ...loadCollectionsState(),
      groups: [{ id: 'g1', name: 'With Missing', spotIds: ['s1', 'missing-1', 's2', 's3'] }],
    };
    const optimized = optimizeGroupRouteOrder(state, 'g1', spotsById);
    expect(optimized.groups[0].spotIds).toEqual(['s1', 's3', 's2', 'missing-1']);
  });
});

describe('v0.4.2 KML & CSV Export', () => {
  const spotsById = new Map([
    [
      'spot-1',
      {
        id: 'spot-1',
        name: '=HYPERLINK("http://evil.com","Click")',
        brand: 'Test & <Brand>',
        category: '美食餐廳',
        nearestStation: '新宿站',
        walkMinutes: 5,
        address: '東京都新宿區, 1-1-1',
        lat: 35.69,
        lng: 139.70,
        note: '+SUM(1,2)',
      },
    ],
  ]);

  const group = {
    id: 'g1',
    name: 'My <Trip> & Food',
    spotIds: ['spot-1'],
    notes: {
      'spot-1': '+SUM(1,2)',
    },
  };

  it('exports CSV with UTF-8 BOM and neutralizes formula injection characters', () => {
    const csv = exportGroupToCsv(group, spotsById);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"\'=HYPERLINK(""http://evil.com"",""Click"")"');
    expect(csv).toContain('"\'+SUM(1,2)"');
    expect(csv).toContain('"東京都新宿區, 1-1-1"');
  });

  it('exports valid KML with escaped XML and lng,lat,0 coordinates', () => {
    const kml = exportGroupToKml(group, spotsById);
    expect(kml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(kml).toContain('<name>My &lt;Trip&gt; &amp; Food</name>');
    expect(kml).toContain('<coordinates>139.7,35.69,0</coordinates>');
    expect(kml).toContain('Test &amp; &lt;Brand&gt;');
  });
});
