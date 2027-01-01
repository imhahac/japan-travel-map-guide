import { describe, it, expect } from 'vitest';
import { getCoordConfidenceMeta, getClosingSoonAlert, extractDiningNuanceTags } from '../../src/utils/spotInsights.js';
import { getStationTransitBadges } from '../../src/utils/transitBadges.js';
import { parseGoogleMapsUrl, parseExternalSpotsText } from '../../src/utils/externalImport.js';
import { detectCrossBrandCentroidStacks, getQualityWarnings } from '../../scripts/core/validator.js';

describe('P0+P1 commercial insights, transit badges & importer', () => {
  it('classifies coordinate confidence accurately', () => {
    expect(getCoordConfidenceMeta({ coordSource: 'official_api', coordPrecision: 'building' })?.level).toBe('high');
    expect(getCoordConfidenceMeta({ coordSource: 'gsi_block', coordPrecision: 'block' })?.level).toBe('medium');
    expect(getCoordConfidenceMeta({ coordSource: 'legacy_coarse', coordPrecision: 'estimated' })?.level).toBe('low');
    expect(getCoordConfidenceMeta({ isExternal: true })).toBeNull();
  });

  it('detects closing-soon warning within 30 minutes in JST and handles split/overnight hours', () => {
    // 2027-01-01 12:30 UTC = 21:30 JST (Friday)
    const nowJst2130 = new Date('2027-01-01T12:30:00Z');
    expect(getClosingSoonAlert('11:00-22:00', nowJst2130)?.minutesRemaining).toBe(30);
    expect(getClosingSoonAlert('11:00-23:30', nowJst2130)).toBeNull();
    expect(getClosingSoonAlert('24時間営業', nowJst2130)).toBeNull();
    // Saturday 14:30 JST (2027-01-02 05:30 UTC) — must NOT trigger Friday lunch break 14:45
    const sat1430 = new Date('2027-01-02T05:30:00Z');
    expect(getClosingSoonAlert('一, 三～五 11:15～14:45, 16:00～20:45 / 六～日 11:15～20:45', sat1430)).toBeNull();
    // Overnight 翌2:00 at 01:40 JST
    const night0140 = new Date('2027-01-01T16:40:00Z');
    expect(getClosingSoonAlert('17:00-翌2:00', night0140)?.minutesRemaining).toBe(20);
  });

  it('extracts bilingual dining nuance rules with negation guards', () => {
    const tags = extractDiningNuanceTags({
      category: 'Tabelog名店',
      notes: '完全予約制、現金のみ、全席禁煙、人気で整理券配布',
      openingHours: '11:30-15:00 不定休'
    }).map((t) => t.id);
    expect(tags).toEqual(expect.arrayContaining(['reserve', 'cash', 'nonsmoking', 'queue', 'irregular']));
    const negated = extractDiningNuanceTags({
      category: '美食餐廳',
      notes: '予約不要・お通しなし・チャージ無料・分煙（喫煙可席あり）・テイクアウト不可・現金のみではありません'
    }).map((t) => t.id);
    expect(negated).toEqual([]);
  });

  it('skips custom/external spots for coord confidence meta', () => {
    expect(getCoordConfidenceMeta({ isCustom: true, coordPrecision: 'building' })).toBeNull();
  });

  it('blocks non-Google host URLs and handles null JSON items in externalImport', () => {
    expect(parseGoogleMapsUrl('https://evil.example/@35.6615,139.6980,17z')).toBeNull();
    expect(parseGoogleMapsUrl('https://www.google.com/maps/@35.6615,139.6980,17z')).toEqual({ lat: 35.6615, lng: 139.698, precision: 'estimated' });
    expect(parseGoogleMapsUrl('https://www.google.com/maps/place/Test/data=!3d35.68!4d139.76')).toEqual({ lat: 35.68, lng: 139.76, precision: 'building' });
    const mixedJson = parseExternalSpotsText('[null, {"name":"渋谷店","lat":35.66,"lng":139.70,"url":"https://www.google.com/maps/@35.66,139.70,17z","note":"好喝"}]');
    expect(mixedJson.spots).toHaveLength(1);
    expect(mixedJson.skipped).toBe(1);
    expect(mixedJson.spots[0].referenceUrl).toContain('google.com/maps');
  });

  it('returns transit/pass badges for key Japan hubs', () => {
    expect(getStationTransitBadges('難波站')).toEqual(expect.arrayContaining(['Rapi:t 直達 KIX']));
    expect(getStationTransitBadges('日暮里站')).toEqual(expect.arrayContaining(['Skyliner 直達']));
    expect(getStationTransitBadges('未知小站')).toEqual([]);
  });

  it('parses Google Maps URLs, CSV, and JSON into validated Japan spots', () => {
    expect(parseGoogleMapsUrl('https://www.google.com/maps/@35.6615,139.6980,17z')).toEqual({ lat: 35.6615, lng: 139.698, precision: 'estimated' });
    expect(parseGoogleMapsUrl('https://www.google.com/maps/place/Test/data=!3d35.68!4d139.76')).toEqual({ lat: 35.68, lng: 139.76, precision: 'building' });

    const res = parseExternalSpotsText(
      '澀谷漢堡, https://www.google.com/maps/@35.6615,139.6980,17z\n海外點, 25.03, 121.56\n大阪章魚燒, 34.6687, 135.5013, 大阪市中央区'
    );
    expect(res.spots).toHaveLength(2);
    expect(res.skipped).toBe(1);
    expect(res.spots[0].coordSource).toBe('user_import');
  });

  it('catches cross-brand centroid stacks while allowing same-building multi-tenant towers', () => {
    const fakeKyotoStack = [
      { id: '1', brand: 'A', name: '1', address: '京都府京都市中京区中之町538-1', lat: 35.01, lng: 135.7514 },
      { id: '2', brand: 'B', name: '2', address: '京都府京都市中京区桜之町415', lat: 35.01, lng: 135.7514 },
      { id: '3', brand: 'C', name: '3', address: '京都府京都市中京区東大文字町302', lat: 35.01, lng: 135.7514 },
      { id: '4', brand: 'D', name: '4', address: '京都府京都市中京区米屋町385', lat: 35.01, lng: 135.7514 }
    ];
    expect(detectCrossBrandCentroidStacks(fakeKyotoStack, 4)).toHaveLength(1);

    const sameBuilding = [
      { id: '1', brand: 'A', name: '1', address: '大阪市北区曽根崎新地 1-10-2 6F', lat: 34.698, lng: 135.4979 },
      { id: '2', brand: 'B', name: '2', address: '大阪府大阪市北区曾根崎新地１丁目１０−２ 7階', lat: 34.698, lng: 135.4979 },
      { id: '3', brand: 'C', name: '3', address: '大阪市北区曽根崎新地 1-10-2 9F', lat: 34.698, lng: 135.4979 },
      { id: '4', brand: 'D', name: '4', address: '大阪市北区曽根崎新地 1-10-2 北新地プレイス 7階', lat: 34.698, lng: 135.4979 }
    ];
    expect(detectCrossBrandCentroidStacks(sameBuilding, 4)).toHaveLength(0);

    expect(getQualityWarnings({ address: '東京都墨田区押上1-1-2<br>ソラマチ', lat: 35.71, lng: 139.81 }).length).toBeGreaterThan(0);
    expect(getQualityWarnings({ address: 'イトーヨーカドー四街道店の情報はこちら', lat: 35.667, lng: 140.165 }).length).toBeGreaterThan(0);
  });
});
