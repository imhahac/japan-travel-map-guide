import { describe, it, expect } from 'vitest';
import {
  classifyCvsBrand,
  osmElementToCvsRecord,
  dedupeCvsRecords,
  buildStationCoverageCells
} from '../../scripts/scrapers/crawl_cvs_osm.js';

const STATIONS = [
  { name: '新宿站', lat: 35.689592, lng: 139.700413, prefecture: '東京都', region: '關東', line: 'JR山手線' }
];
const AIRPORTS = [
  { code: 'OKA', name: '那霸機場', lat: 26.206389, lng: 127.646389, prefecture: '沖繩縣', region: '九州・沖繩' }
];

describe('FamilyMart & Lawson OSM 爬蟲純函式測試', () => {
  it('正確分類 FamilyMart / Lawson / Natural Lawson 並排除非超商節點', () => {
    expect(classifyCvsBrand({ shop: 'convenience', brand: 'ファミリーマート', name: 'ファミリーマート 新宿店' })).toBe('FamilyMart');
    expect(classifyCvsBrand({ shop: 'convenience', brand: 'ローソン', name: 'ローソン 新宿西口店' })).toBe('Lawson');
    expect(classifyCvsBrand({ shop: 'convenience', name: 'ナチュラルローソン 代々木' })).toBe('Lawson');
    expect(classifyCvsBrand({ shop: 'convenience', brand: 'セブン-イレブン' })).toBeNull();
    expect(classifyCvsBrand({ shop: 'supermarket', name: 'ライフ' })).toBeNull();
  });

  it('嚴格過濾 500m 車站圈並保留穩定 ID，不臆測無時間門市', () => {
    const nearEl = {
      id: 123456,
      lat: 35.6905,
      lon: 139.7010,
      tags: { shop: 'convenience', name: 'ファミリーマート 新宿中央東口店', atm: 'yes', 'contact:phone': '03-1111-2222' }
    };
    const farEl = { id: 999999, lat: 35.7200, lon: 139.7010, tags: { shop: 'convenience', name: 'ローソン 遠方店' } };

    const rec = osmElementToCvsRecord(nearEl, STATIONS, AIRPORTS);
    expect(rec).not.toBeNull();
    expect(rec.id).toBe('convenience-fm-123456');
    expect(rec.brand).toBe('FamilyMart');
    expect(rec.nearestStation).toBe('新宿站');
    expect(rec.openingHours).toBe(''); // 不臆測造假
    expect(rec.tags).toContain('ATM 提款');
    expect(osmElementToCvsRecord(farEl, STATIONS, AIRPORTS)).toBeNull();
  });

  it('dedupeCvsRecords 以品牌 + 50m 去重並補齊缺漏電話/營業時間', () => {
    const existing = [
      { id: 'old-fm', brand: 'FamilyMart', lat: 35.6900, lng: 139.7005, phone: '', openingHours: '' }
    ];
    const incoming = [
      { id: 'convenience-fm-1', brand: 'FamilyMart', lat: 35.6901, lng: 139.7006, phone: '03-0000-1111', openingHours: '24小時營業' },
      { id: 'convenience-lw-2', brand: 'Lawson', lat: 35.6901, lng: 139.7006, phone: '', openingHours: '' }
    ];
    const merged = dedupeCvsRecords(existing, incoming);
    expect(merged).toHaveLength(2);
    expect(merged[0].phone).toBe('03-0000-1111');
    expect(merged[0].openingHours).toBe('24小時營業');
  });

  it('buildStationCoverageCells 依車站與機場樞紐密度降序排列', () => {
    const cells = buildStationCoverageCells(STATIONS, AIRPORTS, 0.35);
    expect(cells.length).toBe(2);
    expect(cells[0].hubCount).toBe(2); // airport weight 2
  });
});
