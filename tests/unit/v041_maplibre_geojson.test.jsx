import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import {
  MAPLIBRE_STYLE_PROVIDERS,
  buildRasterStyle,
  getSpotPinColor,
  spotsToGeoJson,
  createGeoJsonCircle
} from '../../src/utils/mapGeoJson.js';
import { calculateDistance } from '../../src/utils/geo.js';
import InteractiveMap from '../../src/components/InteractiveMap.jsx';

describe('v0.4.1 MapLibre GL & OpenFreeMap GeoJSON Tests', () => {
  afterEach(() => {
    cleanup();
  });

  it('1. spotsToGeoJson 應嚴格使用 [lng, lat] 順序、過濾無效座標並配對品牌色票', () => {
    const fc = spotsToGeoJson([
      { id: 't1', name: '東橫INN', brand: '東橫INN', category: '飯店', lat: 35.68, lng: 139.76 },
      { id: 'a1', name: 'APA', brand: 'APA飯店', category: '飯店', lat: 35.69, lng: 139.77 },
      { id: 'c1', name: '私房點', isCustom: true, lat: 35.7, lng: 139.78 },
      { id: 'bad', name: '壞座標' }
    ]);

    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(3);
    expect(fc.features[0].geometry.coordinates).toEqual([139.76, 35.68]);
    expect(fc.features[0].properties.pinColor).toBe('#00489d');
    expect(fc.features[1].properties.pinColor).toBe('#d97706');
    expect(fc.features[2].properties.pinColor).toBe('#7c3aed');
    expect(getSpotPinColor({ category: '便利商店' })).toBe('#16a34a');
  });

  it('2. createGeoJsonCircle 應依緯度修正產製閉合 Polygon 且半徑誤差 < 1%', () => {
    const lat = 35.6812;
    const lng = 139.7671;
    const poly = createGeoJsonCircle(lng, lat, 500, 64);

    expect(poly.type).toBe('Feature');
    expect(poly.geometry.type).toBe('Polygon');
    const ring = poly.geometry.coordinates[0];
    expect(ring).toHaveLength(65);
    expect(ring[0]).toEqual(ring[64]);

    // Check cardinal points distance ~500m
    for (const idx of [0, 16, 32, 48]) {
      const [pLng, pLat] = ring[idx];
      const dist = calculateDistance(lat, lng, pLat, pLng);
      expect(dist).toBeGreaterThan(495);
      expect(dist).toBeLessThan(505);
    }
  });

  it('3. MAPLIBRE_STYLE_PROVIDERS 應包含 OpenFreeMap Liberty/Bright 與國土地理院/衛星/暗夜圖層', () => {
    expect(MAPLIBRE_STYLE_PROVIDERS.ofm_liberty.style).toBe('https://tiles.openfreemap.org/styles/liberty');
    expect(MAPLIBRE_STYLE_PROVIDERS.ofm_bright.style).toBe('https://tiles.openfreemap.org/styles/bright');
    expect(MAPLIBRE_STYLE_PROVIDERS.gsi_pale.style.version).toBe(8);
    expect(MAPLIBRE_STYLE_PROVIDERS.gsi_photo.style.sources['raster-base'].tiles[0]).toContain('seamlessphoto');
    expect(MAPLIBRE_STYLE_PROVIDERS.dark.style).toBe('https://tiles.openfreemap.org/styles/dark');
    expect(MAPLIBRE_STYLE_PROVIDERS.dark.isVector).toBe(true);

    const custom = buildRasterStyle('https://example.com/{z}/{x}/{y}.png', 'test', 18);
    expect(custom.layers[0].type).toBe('raster');
    expect(custom.glyphs).toContain('tiles.openfreemap.org/fonts');
  });

  it('4. InteractiveMap 在無 WebGL 環境（如 jsdom）下應安全降級顯示提示而不崩潰', async () => {
    render(<InteractiveMap spots={[]} theme="light" />);
    await waitFor(() => {
      expect(screen.getByText(/無法啟用 3D 向量地圖/)).toBeInTheDocument();
    });
  });
});
