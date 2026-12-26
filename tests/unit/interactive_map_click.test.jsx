import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';

const mapInstances = [];
const popupInstances = [];

vi.mock('maplibre-gl', () => {
  class MockPopup {
    constructor() {
      this.lngLat = null;
      this.html = '';
      this.dom = null;
      this.removed = false;
      popupInstances.push(this);
    }
    setLngLat(ll) {
      this.lngLat = ll;
      return this;
    }
    setHTML(html) {
      this.html = html;
      return this;
    }
    setDOMContent(dom) {
      this.dom = dom;
      return this;
    }
    addTo() {
      return this;
    }
    remove() {
      this.removed = true;
    }
  }

  class MockMarker {
    setLngLat() { return this; }
    setPopup() { return this; }
    addTo() { return this; }
    remove() {}
  }

  class MockLngLatBounds {
    extend() { return this; }
  }

  class MockMap {
    constructor() {
      this.handlers = new Map();
      this.sources = new Map();
      this.layers = new Map();
      this.canvas = { style: { cursor: '' }, addEventListener: vi.fn(), removeEventListener: vi.fn() };
      this._zoom = 16;
      this.queryRenderedFeatures = vi.fn(() => []);
      mapInstances.push(this);
    }
    on(event, arg2, arg3) {
      if (typeof arg2 === 'function') {
        if (!this.handlers.has(event)) this.handlers.set(event, []);
        this.handlers.get(event).push(arg2);
      } else if (typeof arg3 === 'function') {
        const key = `${event}:${arg2}`;
        if (!this.handlers.has(key)) this.handlers.set(key, []);
        this.handlers.get(key).push(arg3);
      }
    }
    emit(event, payload) {
      (this.handlers.get(event) || []).forEach((fn) => fn(payload));
    }
    addSource(id, opts) {
      const src = {
        ...opts,
        setData: vi.fn((d) => { src.data = d; }),
        getClusterExpansionZoom: vi.fn(async () => 17),
        getClusterLeaves: vi.fn(async () => [])
      };
      this.sources.set(id, src);
      return src;
    }
    getSource(id) {
      return this.sources.get(id);
    }
    addLayer(layer) {
      this.layers.set(layer.id, layer);
    }
    getLayer(id) {
      return this.layers.get(id);
    }
    setFilter() {}
    setStyle() {}
    getZoom() {
      return this._zoom;
    }
    getBounds() {
      return { getNorth: () => 35.7, getSouth: () => 35.6, getEast: () => 139.8, getWest: () => 139.7 };
    }
    getCenter() {
      return { lat: 35.68, lng: 139.76 };
    }
    getCanvas() {
      return this.canvas;
    }
    getContainer() {
      return { querySelector: () => null };
    }
    addControl() {
      return this;
    }
    flyTo() {}
    easeTo() {}
    fitBounds() {}
    resize() {}
    remove() {}
  }

  class MockAttributionControl {
    constructor(opts) {
      this.opts = opts;
    }
  }

  return {
    Map: MockMap,
    Popup: MockPopup,
    Marker: MockMarker,
    LngLatBounds: MockLngLatBounds,
    AttributionControl: MockAttributionControl,
    setWorkerUrl: vi.fn()
  };
});

import InteractiveMap from '../../src/components/InteractiveMap.jsx';

describe('InteractiveMap 點擊聚類與單一地標回歸測試', () => {
  beforeEach(() => {
    mapInstances.length = 0;
    popupInstances.length = 0;
  });

  afterEach(() => {
    cleanup();
  });

  it('1. 點擊單一地標（含 ±7px 觸控容錯）應正常開啟彈窗並觸發 onSelectSpot', async () => {
    const spot = {
      id: 'spot-1',
      name: '大戶屋 東京店',
      brand: '大戶屋',
      category: '美食餐廳',
      nearestStation: '東京站',
      walkMinutes: 4,
      address: '東京都千代田区丸の内1-1',
      lat: 35.6812,
      lng: 139.7671
    };
    const onSelectSpot = vi.fn();
    render(<InteractiveMap spots={[spot]} onSelectSpot={onSelectSpot} />);

    const map = mapInstances[0];
    expect(map).toBeTruthy();

    await act(async () => {
      map.emit('style.load');
    });

    // Simulate exact hit missing, while ±7px bounding box hits unclustered-point
    map.queryRenderedFeatures.mockImplementation((geom) => {
      if (Array.isArray(geom)) {
        return [{ layer: { id: 'unclustered-point' }, properties: { id: 'spot-1' } }];
      }
      return [];
    });

    await act(async () => {
      map.emit('click', { point: { x: 400, y: 300 }, lngLat: { lat: 35.6812, lng: 139.7671 } });
    });

    expect(onSelectSpot).toHaveBeenCalledTimes(1);
    expect(onSelectSpot).toHaveBeenCalledWith(spot);
    expect(popupInstances.length).toBeGreaterThanOrEqual(1);
    const lastPopup = popupInstances[popupInstances.length - 1];
    expect(lastPopup.html).toContain('大戶屋 東京店');
  });

  it('2. 高縮放重疊聚類點擊應安全轉譯 HTML 並可從清單選取地標', async () => {
    const s1 = {
      id: 'spot-a',
      name: '一蘭 <測試>',
      brand: '一蘭拉麵',
      category: '美食餐廳',
      walkMinutes: 3,
      lat: 35.68,
      lng: 139.76
    };
    const onSelectSpot = vi.fn();
    render(<InteractiveMap spots={[s1]} onSelectSpot={onSelectSpot} />);

    const map = mapInstances[0];
    await act(async () => {
      map.emit('style.load');
    });

    const source = map.getSource('spots-source');
    source.getClusterLeaves.mockResolvedValueOnce([{ properties: { id: 'spot-a' } }]);

    map.queryRenderedFeatures.mockImplementation(() => [
      {
        layer: { id: 'clusters' },
        properties: { cluster_id: 99, point_count: 2 },
        geometry: { coordinates: [139.76, 35.68] }
      }
    ]);

    await act(async () => {
      map.emit('click', { point: { x: 500, y: 350 }, lngLat: { lat: 35.68, lng: 139.76 } });
      await Promise.resolve();
      await Promise.resolve();
    });

    const lastPopup = popupInstances[popupInstances.length - 1];
    expect(lastPopup.dom).toBeTruthy();
    expect(lastPopup.dom.textContent).toContain('此處共有 1 處地標');
    expect(lastPopup.dom.innerHTML).toContain('&lt;測試&gt;');

    const item = lastPopup.dom.querySelectorAll('div')[1];
    item.click();
    expect(onSelectSpot).toHaveBeenCalledWith(s1);
  });
});
