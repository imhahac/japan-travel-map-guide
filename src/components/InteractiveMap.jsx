import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

if (typeof maplibregl.setWorkerUrl === 'function' && maplibreWorkerUrl) {
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}
import { Locate, RotateCcw, ZoomIn, ZoomOut, Layers, MapPinPlus, Compass } from 'lucide-react';
import { escapeHtml } from '../utils/sanitize.js';
import {
  MAPLIBRE_STYLE_PROVIDERS,
  spotsToGeoJson,
  createGeoJsonCircle
} from '../utils/mapGeoJson.js';
import {
  createStationPinElement,
  createExternalPinElement,
  createRouteWaypointElement,
  createUserGpsElement,
  buildSpotPopupHtml
} from '../utils/mapMarkers.js';

const EMPTY_FC = { type: 'FeatureCollection', features: [] };

export default function InteractiveMap({
  spots = [],
  selectedSpot,
  selectedStation,
  externalPin = null,
  externalPins = [],
  routeSpots = [],
  hoveredSpotId = null,
  userLocation = null,
  isNearbyMode = false,
  nearbyRadius = 1000,
  onSelectSpot,
  onSelectExternalPin,
  onRequestManualPin,
  onViewportChange,
  onRequestNearby,
  syncWithMapBounds = true,
  mapControlsRef,
  theme = 'light',
  onNotify
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const popupRef = useRef(null);
  const isStyleReadyRef = useRef(false);

  const spotsByIdRef = useRef(new Map());
  const spotsGeoJsonRef = useRef(EMPTY_FC);
  const walkingCirclesRef = useRef(EMPTY_FC);
  const routeLineRef = useRef(EMPTY_FC);

  const stationMarkerRef = useRef(null);
  const externalMarkersRef = useRef([]);
  const routeMarkersRef = useRef([]);
  const userMarkerRef = useRef(null);

  const [userSelectedStyle, setUserSelectedStyle] = useState(null);
  const effectiveStyleKey = userSelectedStyle || (theme === 'dark' ? 'dark' : 'ofm_liberty');
  const initialStyleKeyRef = useRef(effectiveStyleKey);
  const appliedStyleKeyRef = useRef(effectiveStyleKey);

  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isPinDropMode, setIsPinDropMode] = useState(false);
  const [is3DMode, setIs3DMode] = useState(false);
  const [webglError, setWebglError] = useState(false);

  const isPinDropModeRef = useRef(false);
  useEffect(() => {
    isPinDropModeRef.current = isPinDropMode;
  }, [isPinDropMode]);

  const onSelectSpotRef = useRef(onSelectSpot);
  useEffect(() => {
    onSelectSpotRef.current = onSelectSpot;
  }, [onSelectSpot]);

  const onSelectExternalPinRef = useRef(onSelectExternalPin);
  useEffect(() => {
    onSelectExternalPinRef.current = onSelectExternalPin;
  }, [onSelectExternalPin]);

  const onRequestManualPinRef = useRef(onRequestManualPin);
  useEffect(() => {
    onRequestManualPinRef.current = onRequestManualPin;
  }, [onRequestManualPin]);

  const onViewportChangeRef = useRef(onViewportChange);
  useEffect(() => {
    onViewportChangeRef.current = onViewportChange;
  }, [onViewportChange]);

  const selectedStationRef = useRef(selectedStation);
  useEffect(() => {
    selectedStationRef.current = selectedStation;
  }, [selectedStation]);

  const hoveredSpotIdRef = useRef(hoveredSpotId);
  useEffect(() => {
    hoveredSpotIdRef.current = hoveredSpotId;
  }, [hoveredSpotId]);

  // 統一於 style.load 或初始化完成時掛載所有自訂 WebGL GeoJSON 圖層
  const attachCustomLayers = (map) => {
    if (!map) return;

    // 1. Walking radius circles (500m / 1km / 2.5km)
    if (!map.getSource('walking-circles-source')) {
      map.addSource('walking-circles-source', {
        type: 'geojson',
        data: walkingCirclesRef.current
      });
      map.addLayer({
        id: 'walking-circles-fill',
        type: 'fill',
        source: 'walking-circles-source',
        paint: {
          'fill-color': ['get', 'fillColor'],
          'fill-opacity': ['get', 'fillOpacity']
        }
      });
      map.addLayer({
        id: 'walking-circles-line',
        type: 'line',
        source: 'walking-circles-source',
        paint: {
          'line-color': ['get', 'strokeColor'],
          'line-width': 2,
          'line-dasharray': [4, 3]
        }
      });
    }

    // 2. Route polyline layer
    if (!map.getSource('route-line-source')) {
      map.addSource('route-line-source', {
        type: 'geojson',
        data: routeLineRef.current
      });
      map.addLayer({
        id: 'route-line-layer',
        type: 'line',
        source: 'route-line-source',
        paint: {
          'line-color': '#7c3aed',
          'line-width': 3.5,
          'line-opacity': 0.85,
          'line-dasharray': [3, 2]
        }
      });
    }

    // 3. Spots Supercluster source & WebGL GPU layers
    if (!map.getSource('spots-source')) {
      map.addSource('spots-source', {
        type: 'geojson',
        data: spotsGeoJsonRef.current,
        cluster: true,
        clusterMaxZoom: 15,
        clusterRadius: 42
      });

      map.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'spots-source',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': [
            'step',
            ['get', 'point_count'],
            '#1a68d1',
            25,
            '#00489d',
            60,
            '#1e3a8a'
          ],
          'circle-radius': ['step', ['get', 'point_count'], 18, 25, 22, 60, 26],
          'circle-stroke-width': 3,
          'circle-stroke-color': '#ffffff'
        }
      });

      map.addLayer({
        id: 'cluster-count',
        type: 'symbol',
        source: 'spots-source',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 13,
          'text-font': ['Noto Sans Bold', 'Noto Sans Regular']
        },
        paint: {
          'text-color': '#ffffff'
        }
      });

      map.addLayer({
        id: 'unclustered-hover-ring',
        type: 'circle',
        source: 'spots-source',
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'id'], hoveredSpotIdRef.current || '']],
        paint: {
          'circle-color': 'rgba(37, 99, 235, 0.22)',
          'circle-radius': 16,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#2563eb'
        }
      });

      map.addLayer({
        id: 'unclustered-point',
        type: 'circle',
        source: 'spots-source',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['get', 'pinColor'],
          'circle-radius': 8.5,
          'circle-stroke-width': 2.2,
          'circle-stroke-color': '#ffffff'
        }
      });
    }
  };

  // Expose imperative controls to parent
  useEffect(() => {
    if (!mapControlsRef) return;
    mapControlsRef.current = {
      zoomIn: () => mapRef.current?.zoomIn({ duration: 250 }),
      zoomOut: () => mapRef.current?.zoomOut({ duration: 250 }),
      resetJapan: () => {
        setIs3DMode(false);
        mapRef.current?.flyTo({
          center: [138.2529, 36.2048],
          zoom: 5.2,
          pitch: 0,
          bearing: 0,
          duration: 1000
        });
      },
      flyTo: (lat, lng, zoom = 15) => {
        mapRef.current?.flyTo({ center: [lng, lat], zoom, duration: 1100 });
      },
      fitSpotsBounds: (targetSpots) => {
        const map = mapRef.current;
        if (!map || !targetSpots || targetSpots.length === 0) return;
        const valid = targetSpots.filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number');
        if (valid.length === 0) return;
        if (valid.length === 1) {
          map.flyTo({ center: [valid[0].lng, valid[0].lat], zoom: 16, duration: 1000 });
          return;
        }
        const bounds = new maplibregl.LngLatBounds();
        valid.slice(0, 500).forEach((s) => bounds.extend([s.lng, s.lat]));
        map.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: 900 });
      },
      invalidateSize: () => {
        setTimeout(() => {
          mapRef.current?.resize();
        }, 320);
      }
    };
  }, [mapControlsRef]);

  // 1. Initialize MapLibre GL Instance
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return undefined;

    const provider = MAPLIBRE_STYLE_PROVIDERS[initialStyleKeyRef.current] || MAPLIBRE_STYLE_PROVIDERS.ofm_liberty;
    let map;
    try {
      map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: provider.style,
        center: [139.7671, 35.6812],
        zoom: 11,
        attributionControl: true
      });
    } catch {
      queueMicrotask(() => setWebglError(true));
      return undefined;
    }

    mapRef.current = map;

    const openPopupAt = (lng, lat, htmlContent) => {
      if (popupRef.current) popupRef.current.remove();
      popupRef.current = new maplibregl.Popup({ maxWidth: '295px', offset: 14 })
        .setLngLat([lng, lat])
        .setHTML(htmlContent)
        .addTo(map);
    };

    map.on('style.load', () => {
      isStyleReadyRef.current = true;
      attachCustomLayers(map);
    });

    // Cluster click: zoom in or show scrollable list Popup if maxZoom / overlapping
    map.on('click', 'clusters', async (e) => {
      const feature = e.features?.[0];
      if (!feature) return;
      const clusterId = feature.properties.cluster_id;
      const source = map.getSource('spots-source');
      if (!source) return;

      try {
        const zoom = await source.getClusterExpansionZoom(clusterId);
        const coords = feature.geometry.coordinates;
        if (map.getZoom() < 15.5 && zoom <= 16) {
          map.easeTo({ center: coords, zoom: Math.min(zoom, 16), duration: 450 });
          return;
        }
        const leaves = await source.getClusterLeaves(clusterId, 30, 0);
        const spotsInCluster = leaves
          .map((lf) => spotsByIdRef.current.get(lf.properties?.id))
          .filter(Boolean);

        if (spotsInCluster.length > 0) {
          const container = document.createElement('div');
          container.className = 'cluster-popup-container';
          container.style.cssText = 'max-height: 270px; overflow-y: auto; padding: 4px; font-family: inherit; width: 250px;';

          const header = document.createElement('div');
          header.style.cssText = 'font-weight: 700; font-size: 13px; color: #00489d; padding-bottom: 6px; margin-bottom: 8px; border-bottom: 1.5px solid #e2e8f0;';
          header.textContent = `📍 此處共有 ${spotsInCluster.length} 處地標`;
          container.appendChild(header);

          spotsInCluster.forEach((s) => {
            const item = document.createElement('div');
            item.style.cssText = 'padding: 8px 10px; margin-bottom: 6px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0; cursor: pointer;';
            item.innerHTML = `
              <div style="font-weight: 700; font-size: 12px; color: #1e293b; margin-bottom: 2px;">${escapeHtml(s.name)}</div>
              <div style="font-size: 11px; color: #64748b; display: flex; align-items: center; justify-content: space-between;">
                <span>${escapeHtml(s.brand || s.category)} · 步行約 ${Number(s.walkMinutes) || 3} 分</span>
                <span style="color: #2563eb; font-weight: 600;">查看 ›</span>
              </div>
            `;
            item.onclick = (ev) => {
              ev.stopPropagation();
              popupRef.current?.remove();
              onSelectSpotRef.current?.(s);
            };
            container.appendChild(item);
          });

          if (popupRef.current) popupRef.current.remove();
          popupRef.current = new maplibregl.Popup({ maxWidth: '290px', offset: 12 })
            .setLngLat(coords)
            .setDOMContent(container)
            .addTo(map);
        }
      } catch {
        // Ignore transient cluster query errors
      }
    });

    // Unclustered spot click
    map.on('click', 'unclustered-point', (e) => {
      const feature = e.features?.[0];
      if (!feature) return;
      const spot = spotsByIdRef.current.get(feature.properties?.id);
      if (!spot) return;
      openPopupAt(spot.lng, spot.lat, buildSpotPopupHtml(spot, selectedStationRef.current));
      onSelectSpotRef.current?.(spot);
    });

    const setCursor = (c) => {
      const canvas = map.getCanvas();
      if (canvas && !isPinDropModeRef.current) canvas.style.cursor = c;
    };
    map.on('mouseenter', 'clusters', () => setCursor('pointer'));
    map.on('mouseleave', 'clusters', () => setCursor(''));
    map.on('mouseenter', 'unclustered-point', () => setCursor('pointer'));
    map.on('mouseleave', 'unclustered-point', () => setCursor(''));

    // Map click (layer menu close + pin-drop mode)
    map.on('click', (e) => {
      setShowLayerMenu(false);
      if (isPinDropModeRef.current && e?.lngLat) {
        setIsPinDropMode(false);
        onRequestManualPinRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng });
      }
    });

    // 桌機右鍵點擊插針（記錄 mousedown 座標，位移 < 5px 才觸發，避免右鍵拖曳旋轉後誤觸）
    const containerEl = mapContainerRef.current;
    let rightDownPt = null;
    const handleMouseDown = (ev) => {
      if (ev.button === 2) {
        rightDownPt = { x: ev.clientX, y: ev.clientY };
      }
    };
    containerEl.addEventListener('mousedown', handleMouseDown);

    map.on('contextmenu', (e) => {
      if (e?.originalEvent) e.originalEvent.preventDefault();
      if (rightDownPt && e?.originalEvent) {
        const dist = Math.hypot(e.originalEvent.clientX - rightDownPt.x, e.originalEvent.clientY - rightDownPt.y);
        rightDownPt = null;
        if (dist > 5) return;
      }
      if (e?.lngLat) {
        onRequestManualPinRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng });
      }
    });

    // 手機／觸控 600ms 長按插針（iOS Safari 相容，位移 > 10px 或雙指縮放即取消）
    let longPressTimer = null;
    let touchStartPt = null;
    const cancelLongPress = () => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
      touchStartPt = null;
    };
    const handleTouchStart = (ev) => {
      if (!ev.touches || ev.touches.length !== 1) {
        cancelLongPress();
        return;
      }
      const t = ev.touches[0];
      touchStartPt = { x: t.clientX, y: t.clientY };
      longPressTimer = setTimeout(() => {
        if (!touchStartPt || !mapRef.current) return;
        const rect = containerEl.getBoundingClientRect();
        const lngLat = mapRef.current.unproject([touchStartPt.x - rect.left, touchStartPt.y - rect.top]);
        cancelLongPress();
        if (lngLat) {
          onRequestManualPinRef.current?.({ lat: lngLat.lat, lng: lngLat.lng });
        }
      }, 600);
    };
    const handleTouchMove = (ev) => {
      if (!touchStartPt || !ev.touches || ev.touches.length !== 1) {
        cancelLongPress();
        return;
      }
      const t = ev.touches[0];
      if (Math.hypot(t.clientX - touchStartPt.x, t.clientY - touchStartPt.y) > 10) {
        cancelLongPress();
      }
    };
    containerEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    containerEl.addEventListener('touchmove', handleTouchMove, { passive: true });
    containerEl.addEventListener('touchend', cancelLongPress, { passive: true });
    containerEl.addEventListener('touchcancel', cancelLongPress, { passive: true });
    map.on('movestart', cancelLongPress);
    map.on('zoomstart', cancelLongPress);

    const emitViewport = () => {
      if (!mapRef.current || !onViewportChangeRef.current) return;
      const b = mapRef.current.getBounds();
      const c = mapRef.current.getCenter();
      if (b && c) {
        onViewportChangeRef.current({
          north: b.getNorth(),
          south: b.getSouth(),
          east: b.getEast(),
          west: b.getWest(),
          center: { lat: c.lat, lng: c.lng },
          zoom: mapRef.current.getZoom()
        });
      }
    };

    let moveTimer = null;
    const handleMapMove = () => {
      if (moveTimer) clearTimeout(moveTimer);
      moveTimer = setTimeout(emitViewport, 100);
    };
    map.on('moveend', handleMapMove);
    map.on('zoomend', handleMapMove);
    map.on('load', emitViewport);

    return () => {
      if (moveTimer) clearTimeout(moveTimer);
      cancelLongPress();
      containerEl.removeEventListener('mousedown', handleMouseDown);
      containerEl.removeEventListener('touchstart', handleTouchStart);
      containerEl.removeEventListener('touchmove', handleTouchMove);
      containerEl.removeEventListener('touchend', cancelLongPress);
      containerEl.removeEventListener('touchcancel', cancelLongPress);
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
      isStyleReadyRef.current = false;
    };
  }, []);

  // 2. Switch Style Dynamically (skip initial mount duplicate setStyle)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || effectiveStyleKey === appliedStyleKeyRef.current) return;
    appliedStyleKeyRef.current = effectiveStyleKey;
    isStyleReadyRef.current = false;
    const provider = MAPLIBRE_STYLE_PROVIDERS[effectiveStyleKey] || MAPLIBRE_STYLE_PROVIDERS.ofm_liberty;
    map.setStyle(provider.style);
  }, [effectiveStyleKey]);

  // 3. Update Spots WebGL Supercluster Source
  useEffect(() => {
    const map = mapRef.current;
    const byId = new Map();
    spots.forEach((s) => {
      if (s?.id) byId.set(s.id, s);
    });
    spotsByIdRef.current = byId;

    const fc = spotsToGeoJson(spots);
    spotsGeoJsonRef.current = fc;
    if (spots.length === 0) popupRef.current?.remove();

    if (map && isStyleReadyRef.current) {
      map.getSource('spots-source')?.setData(fc);
    }
  }, [spots]);

  // 4. Update Hover Highlight Filter on GPU
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isStyleReadyRef.current || !map.getLayer('unclustered-hover-ring')) return;
    map.setFilter('unclustered-hover-ring', [
      'all',
      ['!', ['has', 'point_count']],
      ['==', ['get', 'id'], hoveredSpotId || '']
    ]);
  }, [hoveredSpotId]);

  // 5. Update Walking Circles (Station + External + Nearby GPS)
  useEffect(() => {
    const map = mapRef.current;
    const features = [];

    if (selectedStation && typeof selectedStation.lat === 'number' && typeof selectedStation.lng === 'number') {
      const c500 = createGeoJsonCircle(selectedStation.lng, selectedStation.lat, 500);
      c500.properties = { ...c500.properties, fillColor: '#10b981', fillOpacity: 0.12, strokeColor: '#10b981' };
      const c1000 = createGeoJsonCircle(selectedStation.lng, selectedStation.lat, 1000);
      c1000.properties = { ...c1000.properties, fillColor: '#f59e0b', fillOpacity: 0.06, strokeColor: '#f59e0b' };
      features.push(c1000, c500);
    }

    if (externalPin && typeof externalPin.lat === 'number' && typeof externalPin.lng === 'number') {
      const c500 = createGeoJsonCircle(externalPin.lng, externalPin.lat, 500);
      c500.properties = { ...c500.properties, fillColor: '#7c3aed', fillOpacity: 0.1, strokeColor: '#7c3aed' };
      const c1000 = createGeoJsonCircle(externalPin.lng, externalPin.lat, 1000);
      c1000.properties = { ...c1000.properties, fillColor: '#a855f7', fillOpacity: 0.05, strokeColor: '#a855f7' };
      features.push(c1000, c500);
    }

    if (isNearbyMode && userLocation && typeof userLocation.lat === 'number' && typeof userLocation.lng === 'number') {
      const c500 = createGeoJsonCircle(userLocation.lng, userLocation.lat, 500);
      c500.properties = { ...c500.properties, fillColor: '#10b981', fillOpacity: 0.1, strokeColor: '#10b981' };
      features.push(c500);
      if (nearbyRadius >= 1000) {
        const c1000 = createGeoJsonCircle(userLocation.lng, userLocation.lat, 1000);
        c1000.properties = { ...c1000.properties, fillColor: '#f59e0b', fillOpacity: 0.05, strokeColor: '#f59e0b' };
        features.push(c1000);
      }
      if (nearbyRadius > 1000) {
        const cOuter = createGeoJsonCircle(userLocation.lng, userLocation.lat, nearbyRadius);
        cOuter.properties = { ...cOuter.properties, fillColor: '#3b82f6', fillOpacity: 0.03, strokeColor: '#2563eb' };
        features.push(cOuter);
      }
    }

    const fc = { type: 'FeatureCollection', features };
    walkingCirclesRef.current = fc;
    if (map && isStyleReadyRef.current) {
      map.getSource('walking-circles-source')?.setData(fc);
    }
  }, [selectedStation, externalPin, isNearbyMode, userLocation, nearbyRadius]);

  // 6. Station DOM Marker & FlyTo
  useEffect(() => {
    const map = mapRef.current;
    stationMarkerRef.current?.remove();
    stationMarkerRef.current = null;
    if (!map || !selectedStation || typeof selectedStation.lat !== 'number' || typeof selectedStation.lng !== 'number') return;

    const popup = new maplibregl.Popup({ offset: 22 }).setHTML(`
      <div style="font-family: inherit; padding: 6px; text-align: center;">
        <div style="font-size: 11px; color: #b45309; font-weight: 700;">主要樞紐車站</div>
        <div style="font-size: 17px; font-weight: 800; color: #0f172a;">${escapeHtml(selectedStation.name)}</div>
        <div style="font-size: 12px; color: #64748b; margin-top: 4px;">生活圈內有 ${Number(selectedStation.count) || 0} 間周邊飯店 / 店家</div>
      </div>
    `);

    stationMarkerRef.current = new maplibregl.Marker({ element: createStationPinElement() })
      .setLngLat([selectedStation.lng, selectedStation.lat])
      .setPopup(popup)
      .addTo(map);

    map.flyTo({ center: [selectedStation.lng, selectedStation.lat], zoom: 15, duration: 1100 });
  }, [selectedStation]);

  // 7. External Place DOM Markers (Multi-pin + Single Focused)
  useEffect(() => {
    const map = mapRef.current;
    externalMarkersRef.current.forEach((m) => m.remove());
    externalMarkersRef.current = [];
    if (!map) return;

    const pinsToRender = [];
    const seenIds = new Set();
    if (Array.isArray(externalPins)) {
      externalPins.forEach((p) => {
        if (p && typeof p.lat === 'number' && typeof p.lng === 'number' && !seenIds.has(p.id)) {
          seenIds.add(p.id);
          pinsToRender.push(p);
        }
      });
    }
    if (externalPin && typeof externalPin.lat === 'number' && typeof externalPin.lng === 'number' && !seenIds.has(externalPin.id)) {
      pinsToRender.push(externalPin);
    }

    const isMulti = pinsToRender.length > 1;
    pinsToRender.forEach((place, idx) => {
      const isFocused = Boolean(externalPin && externalPin.id === place.id) || !isMulti;
      const el = createExternalPinElement(isMulti ? idx + 1 : null, isFocused);
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectExternalPinRef.current?.(place);
      });

      const popup = new maplibregl.Popup({ offset: 20 }).setHTML(`
        <div style="font-family: inherit; padding: 6px; text-align: center; max-width: 240px;">
          <div style="font-size: 11px; color: #7c3aed; font-weight: 700;">🌐 線上查詢地點${isMulti ? ` #${idx + 1}` : '（未收錄）'}</div>
          <div style="font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px;">${escapeHtml(place.name)}</div>
          ${place.address ? `<div style="font-size: 11px; color: #64748b; margin-top: 4px;">${escapeHtml(place.address)}</div>` : ''}
        </div>
      `);

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([place.lng, place.lat])
        .setPopup(popup)
        .addTo(map);
      externalMarkersRef.current.push(marker);
    });
  }, [externalPin, externalPins]);

  // 8. User GPS DOM Marker
  useEffect(() => {
    const map = mapRef.current;
    userMarkerRef.current?.remove();
    userMarkerRef.current = null;
    if (!map || !userLocation || typeof userLocation.lat !== 'number' || typeof userLocation.lng !== 'number') return;

    userMarkerRef.current = new maplibregl.Marker({ element: createUserGpsElement() })
      .setLngLat([userLocation.lng, userLocation.lat])
      .addTo(map);
  }, [userLocation]);

  // 9. Route Polyline & Numbered Waypoint DOM Markers
  useEffect(() => {
    const map = mapRef.current;
    routeMarkersRef.current.forEach((m) => m.remove());
    routeMarkersRef.current = [];

    const valid = (routeSpots || []).filter((s) => s && typeof s.lat === 'number' && typeof s.lng === 'number');
    const fc =
      valid.length >= 2
        ? {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'LineString', coordinates: valid.map((s) => [s.lng, s.lat]) },
                properties: {}
              }
            ]
          }
        : EMPTY_FC;

    routeLineRef.current = fc;
    if (map && isStyleReadyRef.current) {
      map.getSource('route-line-source')?.setData(fc);
    }

    if (map && valid.length >= 2) {
      valid.forEach((s, idx) => {
        const el = createRouteWaypointElement(idx + 1);
        el.title = `${idx + 1}. ${s.name}`;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onSelectSpotRef.current?.(s);
        });
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([s.lng, s.lat])
          .addTo(map);
        routeMarkersRef.current.push(marker);
      });
    }
  }, [routeSpots]);

  // 10. Focus Selected Spot & Open Popup (or close Popup when deselected)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!selectedSpot) {
      popupRef.current?.remove();
      return;
    }
    if (typeof selectedSpot.lat !== 'number' || typeof selectedSpot.lng !== 'number') return;

    if (!selectedSpot.isExternal) {
      map.flyTo({ center: [selectedSpot.lng, selectedSpot.lat], zoom: 16, duration: 950 });
    }
    if (popupRef.current) popupRef.current.remove();
    popupRef.current = new maplibregl.Popup({ maxWidth: '295px', offset: 14 })
      .setLngLat([selectedSpot.lng, selectedSpot.lat])
      .setHTML(buildSpotPopupHtml(selectedSpot, selectedStationRef.current))
      .addTo(map);
  }, [selectedSpot]);

  const handleZoomIn = () => mapRef.current?.zoomIn({ duration: 250 });
  const handleZoomOut = () => mapRef.current?.zoomOut({ duration: 250 });
  const handleResetJapan = () => {
    setIs3DMode(false);
    mapRef.current?.flyTo({
      center: [138.2529, 36.2048],
      zoom: 5.2,
      pitch: 0,
      bearing: 0,
      duration: 1000
    });
  };
  const handleToggle3D = () => {
    const next = !is3DMode;
    setIs3DMode(next);
    mapRef.current?.easeTo({ pitch: next ? 48 : 0, duration: 550 });
  };
  const handleResetNorth = () => {
    mapRef.current?.easeTo({ bearing: 0, pitch: 0, duration: 450 });
    setIs3DMode(false);
  };

  const handleLocateMe = () => {
    if (onRequestNearby) {
      onRequestNearby();
      return;
    }
    if (!navigator.geolocation) {
      onNotify?.('您的裝置不支援定位功能');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude } = pos.coords;
        mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 15, duration: 1100 });
        onNotify?.('已定位至您的目前位置');
      },
      (err) => {
        setIsLocating(false);
        onNotify?.('無法取得位置權限：' + (err.message || '請確認瀏覽器定位設定'));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className={`map-container ${isPinDropMode ? 'pin-drop-cursor' : ''}`} style={{ position: 'relative' }}>
      {webglError ? (
        <div className="map-webgl-fallback">
          <h4>無法啟用 3D 向量地圖（WebGL 未開啟）</h4>
          <p>您的裝置或瀏覽器目前停用了 WebGL，仍可透過左側清單與搜尋功能查看日本地標與步行導航。</p>
        </div>
      ) : (
        <div id="maplibre-map" ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
      )}

      {isPinDropMode && (
        <div className="pin-drop-mode-banner">
          <span>📍 點擊地圖任意位置建立自訂私房點</span>
          <button type="button" className="banner-reset-btn" onClick={() => setIsPinDropMode(false)}>
            取消
          </button>
        </div>
      )}

      {syncWithMapBounds && spots.length > 0 && (
        <div className="map-viewport-sync-indicator">
          <span className="sync-dot" />
          <span>已依地圖視野同步清單</span>
        </div>
      )}

      <div className="map-floating-panel">
        <div style={{ position: 'relative' }}>
          <button
            className="map-control-btn"
            onClick={() => setShowLayerMenu((prev) => !prev)}
            title="切換地圖圖層風格"
            aria-label="切換地圖圖層風格"
          >
            <Layers size={18} color="#00489d" />
          </button>

          {showLayerMenu && (
            <div style={{
              position: 'absolute',
              top: 0,
              right: '48px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              boxShadow: 'var(--shadow-lg)',
              padding: '0.4rem',
              width: '235px',
              zIndex: 1100,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.3rem'
            }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, padding: '0.2rem 0.5rem' }}>
                選擇向量 / 官方地圖圖資
              </div>
              {Object.values(MAPLIBRE_STYLE_PROVIDERS).map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setUserSelectedStyle(p.id);
                    setShowLayerMenu(false);
                  }}
                  style={{
                    background: effectiveStyleKey === p.id ? 'var(--primary-light)' : 'transparent',
                    color: effectiveStyleKey === p.id ? 'var(--primary)' : 'var(--text-main)',
                    border: 'none',
                    textAlign: 'left',
                    padding: '0.45rem 0.6rem',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: effectiveStyleKey === p.id ? 700 : 500,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <span>{p.name}</span>
                  {effectiveStyleKey === p.id && <span style={{ fontSize: '0.75rem' }}>✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          className={`map-control-btn map-3d-btn ${is3DMode ? 'active-3d' : ''}`}
          onClick={handleToggle3D}
          title={is3DMode ? '切換回 2D 平面視角' : '切換為 3D 立體建築視角'}
          aria-label="切換 2D / 3D 視角"
        >
          <span>{is3DMode ? '2D' : '3D'}</span>
        </button>

        <button
          className="map-control-btn"
          onClick={handleResetNorth}
          title="指北針歸零（重設旋轉與傾角）"
          aria-label="重設正北方向"
        >
          <Compass size={17} />
        </button>

        {onRequestManualPin && (
          <button
            className={`map-control-btn ${isPinDropMode ? 'active-pin-drop' : ''}`}
            onClick={() => setIsPinDropMode((prev) => !prev)}
            title="在地圖手動插針建立自訂私房點（或桌機右鍵／手機長按地圖）"
            aria-label="手動插針建立私房點"
          >
            <MapPinPlus size={18} color={isPinDropMode ? '#ffffff' : '#7c3aed'} />
          </button>
        )}

        <button
          className={`map-control-btn ${isLocating ? 'locating' : ''}`}
          onClick={handleLocateMe}
          title="定位我的目前位置"
          aria-label="定位我的目前位置"
        >
          <Locate size={18} color="var(--primary)" />
        </button>
        <button className="map-control-btn" onClick={handleResetJapan} title="重設地圖檢視全日本">
          <RotateCcw size={16} />
        </button>
        <button className="map-control-btn map-zoom-btn" onClick={handleZoomIn} title="放大">
          <ZoomIn size={18} />
        </button>
        <button className="map-control-btn map-zoom-btn" onClick={handleZoomOut} title="縮小">
          <ZoomOut size={18} />
        </button>
      </div>
    </div>
  );
}
