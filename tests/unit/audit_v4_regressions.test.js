import { describe, it, expect } from 'vitest';
import { evaluateJapanOpenStatus } from '../../src/utils/features.js';
import { evaluateItineraryHealth } from '../../src/utils/itineraryHealth.js';
import { sanitizeCustomSpotRecord } from '../../src/utils/collectionsStorage.js';
import { neutralizeCsvCell, exportGroupToKml, exportGroupToGpx } from '../../src/utils/collectionsExport.js';
import { isPrefectureConsistent, matchRecordInOsmIndex } from '../../scripts/scrapers/crawl_tabelog.js';
import { formatSpotRecord } from '../../scripts/scrapers/crawler_utils.js';

describe('Audit v4 P0/P1 Regression Tests', () => {
  it('evaluateJapanOpenStatus handles Friday overnight into Saturday 01:00 JST', () => {
    // 2026-12-25 is Friday; 2026-12-25T16:00:00Z = Saturday 2026-12-26 01:00 JST
    const res = evaluateJapanOpenStatus('月～金 22:00～翌03:00 / 土・日 公休', new Date('2026-12-25T16:00:00Z'));
    expect(res.status).toBe('open');
  });

  it('evaluateJapanOpenStatus does not misparse leading parenthetical notes as day filters', () => {
    // 2026-12-26T03:00:00Z = 12:00 JST
    const res = evaluateJapanOpenStatus('(季節限定) 10:00-18:00', new Date('2026-12-26T03:00:00Z'));
    expect(res.status).toBe('open');
  });

  it('evaluateItineraryHealth flags closed venues in the night slot', () => {
    const spotsById = new Map([
      ['cafe-1', { id: 'cafe-1', name: '朝咖啡', lat: 35.69, lng: 139.7, category: '美食餐廳', openingHours: '08:00-18:00' }]
    ]);
    const health = evaluateItineraryHealth(
      { spotIds: ['cafe-1'], schedule: { 'cafe-1': { day: 1, slot: 'night' } }, tripStartDate: '2026-12-26' },
      spotsById,
      'all'
    );
    expect(health.warnings.some((w) => w.type === 'slot_closed' && w.spotId === 'cafe-1')).toBe(true);
  });

  it('sanitizeCustomSpotRecord allows eastern Hokkaido pins up to lng 146.5', () => {
    const rec = sanitizeCustomSpotRecord({
      id: 'custom-nemuro',
      name: '納沙布岬',
      lat: 43.385,
      lng: 145.816,
      address: '北海道根室市納沙布'
    });
    expect(rec).not.toBeNull();
    const extremeEast = sanitizeCustomSpotRecord({
      id: 'custom-east',
      name: '東端測試',
      lat: 43.4,
      lng: 146.3,
      address: '北海道'
    });
    expect(extremeEast).not.toBeNull();
  });

  it('neutralizeCsvCell strips leading spaces before formula characters and KML/GPX skip NaN coords', () => {
    expect(neutralizeCsvCell('  =SUM(1,1)')).toBe(`"'  =SUM(1,1)"`);
    const badGroup = { name: 'Test', spotIds: ['bad-1'], notes: {}, schedule: {} };
    const map = new Map([['bad-1', { id: 'bad-1', name: 'Bad', lat: NaN, lng: Infinity }]]);
    expect(exportGroupToKml(badGroup, map)).not.toContain('NaN');
    expect(exportGroupToGpx(badGroup, map)).not.toContain('Infinity');
  });

  it('crawl_tabelog isPrefectureConsistent rejects Tokyo address for Kyoto prefecture', () => {
    expect(isPrefectureConsistent('京都府', '〒160-0022 東京都新宿区新宿3-1-1')).toBe(false);
    expect(isPrefectureConsistent('京都府', '〒604-8006 京都府京都市中京区河原町')).toBe(true);
  });

  it('crawl_tabelog matchRecordInOsmIndex requires exact normalized name (rejects NK->anko / substring false matches)', () => {
    const osmIdx = {
      東京都: [
        { name: 'anko', lat: 35.68, lng: 139.7, address: '〒160-0022 東京都新宿区新宿3-1-1' },
        { name: 'リストランテ', lat: 35.74, lng: 139.46, address: '〒189-0013 東京都東村山市栄町1-1-1' },
        { name: 'カレー屋 Ghar', lat: 35.69, lng: 139.71, address: '〒160-0022 東京都新宿区新宿2-1-1' },
        { name: 'ウチキパン', lat: 35.69, lng: 139.72, address: '〒160-0022 東京都新宿区新宿4-1-1' }
      ]
    };
    expect(matchRecordInOsmIndex({ nameJa: 'NK', prefecture: '東京都' }, osmIdx)).toBeNull();
    expect(matchRecordInOsmIndex({ nameJa: 'リストランテ ペガソ', prefecture: '東京都' }, osmIdx)).toBeNull();
    expect(matchRecordInOsmIndex({ nameJa: 'カレー屋バンバン', prefecture: '東京都' }, osmIdx)).toBeNull();
    expect(matchRecordInOsmIndex({ nameJa: 'ウチキパン', prefecture: '東京都' }, osmIdx)).not.toBeNull();
  });

  it('crawler_utils formatSpotRecord does not tag suburban walkMinutes:null as <=3 min walk', () => {
    const rec = formatSpotRecord(
      {
        id: 'test-suburban',
        brand: '測試品牌',
        name: '郊區店',
        address: '北海道稚内市宝来1-1-1',
        lat: 45.415,
        lng: 141.673,
        category: '美食餐廳'
      },
      [{ name: '東京站', lat: 35.6812, lng: 139.7671, prefecture: '東京都', region: '關東', line: 'JR' }]
    );
    expect(rec.walkMinutes).toBeNull();
    expect(rec.tags).not.toContain('車站步行3分內');
    expect(rec.stationAccess).not.toContain('null');
  });
});
