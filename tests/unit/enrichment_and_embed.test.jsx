import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  normalizeOpeningHoursText,
  extractHoursFromLegacyNotes,
  isStoreNameCompatible,
  mergeSpotEnrichments
} from '../../scripts/core/enrichment_merger.js';
import { buildSpatialEnrichmentTiles, matchOsmElementsToSpots } from '../../scripts/enrich_from_osm.js';
import { buildPlacesSearchRequest } from '../../scripts/enrich_google_place_ids.js';
import { extractSpotFeatures } from '../../src/utils/features.js';
import {
  buildGoogleStreetViewUrl,
  buildGoogleEmbedStreetViewUrl,
  buildGoogleEmbedPlaceUrl
} from '../../src/utils/navigation.js';
import { sanitizeTelHref } from '../../src/utils/sanitize.js';
import SpotEmbedModal from '../../src/components/SpotEmbedModal.jsx';
import SpotInspector from '../../src/components/SpotInspector.jsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Phase 1 & 2 資料補遺與 Google Embed 免費整合測試', () => {
  it('normalizeOpeningHoursText 正確轉換 OSM opening_hours 與 24H 標記', () => {
    expect(normalizeOpeningHoursText('24/7')).toBe('24小時營業');
    expect(normalizeOpeningHoursText('Mo-Su 00:00-24:00')).toBe('24小時營業');
    expect(normalizeOpeningHoursText('Mo-Fr 11:00-14:30; Sa,Su 11:00-22:00; PH off')).toBe(
      '一～五 11:00～14:30 / 六,日 11:00～22:00 / 國定假日 公休'
    );
    expect(
      normalizeOpeningHoursText(
        'Fr 10:00-21:00, Mo 10:00-21:00, Sa 10:00-21:00, Su 10:00-21:00, Th 10:00-21:00, Tu 10:00-21:00, We 10:00-21:00'
      )
    ).toBe('10:00～21:00');
    expect(
      normalizeOpeningHoursText(
        'Fr 10:30-16:00, 17:00-23:00, Mo 10:30-16:00, 17:00-22:00, Sa 10:00-16:00, 17:00-23:00, Su 10:00-16:00, 17:00-22:00, Th 10:30-16:00, 17:00-22:00, Tu 10:30-16:00, 17:00-22:00, We 10:30-16:00, 17:00-22:00'
      )
    ).toBe(
      '一～四 10:30～16:00, 17:00～22:00 / 五 10:30～16:00, 17:00～23:00 / 六 10:00～16:00, 17:00～23:00 / 日 10:00～16:00, 17:00～22:00'
    );
    expect(normalizeOpeningHoursText('24時間営業')).toBe('24小時營業');
    expect(normalizeOpeningHoursText('-')).toBe('');
  });

  it('sanitizeTelHref 過濾非法字元並阻擋異常協定注入', () => {
    expect(sanitizeTelHref('03-1234-5678')).toBe('tel:03-1234-5678');
    expect(sanitizeTelHref('+81 3-1234-5678 (內線)')).toBe('tel:+813-1234-5678');
    expect(sanitizeTelHref('javascript:alert(1)')).toBe('');
    expect(sanitizeTelHref('123')).toBe('');
  });

  it('extractHoursFromLegacyNotes 僅萃取真實營業時段，不採信「以門市公告為準」', () => {
    expect(extractHoursFromLegacyNotes('すき家 新宿店，營業時間：05:00～23:00。', [])).toBe('05:00～23:00');
    expect(extractHoursFromLegacyNotes('大戶屋 銀座店，營業時間：以門市公告為準。', [])).toBe('');
    expect(extractHoursFromLegacyNotes('便利商店', ['24小時營業'])).toBe('24小時營業');
  });

  it('extractSpotFeatures 將結構化 openingHours 納入 24 小時營業篩選', () => {
    const feats = extractSpotFeatures({ name: '丸龜測試店', openingHours: '24小時營業', tags: [] });
    expect(feats).toContain('24h');
  });

  it('isStoreNameCompatible 與 OSM 補遺匹配嚴守 60m 與店名相容防鄰居誤配', () => {
    expect(isStoreNameCompatible('麺屋 周郷', '麺屋 周郷')).toBe(true);
    expect(isStoreNameCompatible('東橫INN 新宿歌舞伎町', '東横INN新宿歌舞伎町')).toBe(true);
    expect(isStoreNameCompatible('一蘭 新宿中央東口店', '星巴克 新宿店')).toBe(false);

    const spots = [
      { id: 'spot-1', name: '一蘭 新宿店', nameJa: '一蘭 新宿中央東口店', lat: 35.691, lng: 139.702, openingHours: '', phone: '' }
    ];
    const tiles = buildSpatialEnrichmentTiles(spots);
    expect(tiles.length).toBe(1);

    const elements = [
      // 鄰居店距離較近但店名完全不相容 -> 應拒絕
      { type: 'node', id: 1, lat: 35.69102, lon: 139.70202, tags: { name: 'セブンイレブン 新宿東口', opening_hours: '24/7', phone: '03-0000-0001' } },
      // 同店距離 15m -> 應命中
      { type: 'node', id: 2, lat: 35.6911, lon: 139.7021, tags: { name: '一蘭 新宿中央東口店', opening_hours: 'Mo-Su 10:00-23:00', phone: '03-1111-2222' } },
      // 距離超過 60m -> 應拒絕
      { type: 'node', id: 3, lat: 35.693, lon: 139.702, tags: { name: '一蘭 新宿中央東口店', opening_hours: 'Mo-Su 09:00-21:00' } }
    ];

    const matched = matchOsmElementsToSpots(spots, elements, 60);
    expect(matched.get('spot-1')?.phone).toBe('03-1111-2222');
    expect(matched.get('spot-1')?.openingHours).toBe('10:00～23:00');
  });

  it('mergeSpotEnrichments 嚴格遵守「官方爬蟲原值 > OSM 補遺」合併優先序', () => {
    const merged = mergeSpotEnrichments(
      { id: 's1', name: 'Test', phone: '03-9999-0000', openingHours: '10:00～21:00', googlePlaceId: '' },
      { s1: { phone: '03-1111-2222', openingHours: '11:00～20:00' } },
      { s1: { placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4' } }
    );
    expect(merged.phone).toBe('03-9999-0000');
    expect(merged.openingHours).toBe('10:00～21:00');
    expect(merged.googlePlaceId).toBe('ChIJN1t_tDeuEmsRUsoyG83frY4');
  });

  it('buildPlacesSearchRequest 計費護欄：IDs-Only 預設嚴格僅用 places.id 與窄矩形框', () => {
    const req = buildPlacesSearchRequest(
      {
        id: 'tabelog-12345',
        name: '麵屋 周鄉',
        nameJa: '麺屋 周郷',
        address: '日本、〒105-0004 東京都港区新橋4丁目19-1',
        lat: 35.6644,
        lng: 139.7574
      },
      'fake-test-key'
    );

    expect(req.init.headers['X-Goog-FieldMask']).toBe('places.id');
    const body = JSON.parse(req.init.body);
    expect(body.locationRestriction.rectangle).toBeDefined();
    expect(body.locationBias).toBeUndefined();
    expect(body.pageSize).toBe(1);
    expect(body.languageCode).toBe('ja');

    const proReq = buildPlacesSearchRequest(
      { id: 'michelin-1', nameJa: '銀座 しのはら', prefecture: '東京都', lat: 35.67, lng: 139.76 },
      'fake-test-key',
      { verifyPro: true }
    );
    expect(proReq.init.headers['X-Goog-FieldMask']).toBe('places.id,places.displayName');
  });

  it('Google Street View 與 Embed URL 工具支援 place_id 與無金鑰降級', () => {
    const spot = {
      id: 't-1',
      name: '一蘭 新宿',
      nameJa: '一蘭 新宿',
      address: '東京都新宿区新宿3-34-11',
      lat: 35.691,
      lng: 139.702,
      googlePlaceId: 'ChIJ_TEST_123'
    };

    expect(buildGoogleStreetViewUrl(spot)).toBe(
      'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=35.691,139.702'
    );
    expect(buildGoogleEmbedStreetViewUrl(spot, 'EMBED_KEY')).toContain(
      'https://www.google.com/maps/embed/v1/streetview?'
    );
    expect(buildGoogleEmbedPlaceUrl(spot, 'EMBED_KEY')).toContain('q=place_id%3AChIJ_TEST_123');
    expect(buildGoogleEmbedPlaceUrl(spot, 'EMBED_KEY', { forceQueryFallback: true })).not.toContain('place_id');
    expect(buildGoogleEmbedStreetViewUrl(spot, '')).toBe('');
  });

  it('SpotInspector 預設不掛載 iframe，且正確展示營業時間與撥號電話', () => {
    const spot = {
      id: 's-1',
      category: '美食餐廳',
      brand: '丸亀製麺',
      name: '丸亀製麺 新橋',
      address: '東京都港区新橋1-1-1',
      nearestStation: '新橋站',
      walkMinutes: 3,
      lat: 35.666,
      lng: 139.758,
      openingHours: '10:30～22:00',
      phone: '03-1234-5678'
    };

    render(
      <SpotInspector
        spot={spot}
        onClose={() => {}}
        onOpenEmbedPreview={() => {}}
      />
    );

    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.getByText(/10:30～22:00/)).toBeInTheDocument();
    const telLink = screen.getByRole('link', { name: /03-1234-5678/ });
    expect(telLink).toHaveAttribute('href', 'tel:03-1234-5678');
    expect(screen.getByRole('button', { name: /360° 街景/ })).toBeInTheDocument();
  });

  it('SpotEmbedModal 具備無金鑰自動降級與 place_id / 店名切換按鈕', () => {
    const spot = {
      id: 's-2',
      name: '麺屋 周郷',
      address: '東京都港区新橋4-19-1',
      lat: 35.6644,
      lng: 139.7574,
      googlePlaceId: 'ChIJ_PLACE_999'
    };

    // 1. 無 Key 時不渲染壞掉 iframe，提供免金鑰官方街景按鈕
    const { rerender } = render(<SpotEmbedModal spot={spot} embedApiKey="" onClose={() => {}} />);
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.getByText('免金鑰快速開啟實景視角')).toBeInTheDocument();

    // 2. 有 Key 時按需渲染 Street View iframe，切到商家卡後可用 place_id 並切換至店名搜尋
    rerender(<SpotEmbedModal spot={spot} embedApiKey="TEST_EMBED_KEY" initialMode="place" onClose={() => {}} />);
    const iframe = document.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe.getAttribute('src')).toContain('place_id%3AChIJ_PLACE_999');

    fireEvent.click(screen.getByRole('button', { name: /改以「店名＋地址」搜尋/ }));
    expect(document.querySelector('iframe').getAttribute('src')).not.toContain('place_id%3AChIJ_PLACE_999');
  });
});
