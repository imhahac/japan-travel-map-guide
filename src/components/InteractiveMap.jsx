import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

if (typeof maplibregl.setWorkerUrl === 'function' && maplibreWorkerUrl) {
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}
import MapFloatingControls from './MapFloatingControls.jsx';
import { useMapOverlays } from '../hooks/useMapOverlays.js';
import { MAPLIBRE_STYLE_PROVIDERS, buildOfflineFallbackStyle } from '../utils/mapGeoJson.js';
import { attachCustomMapLayers } from '../utils/mapLayers.js';
import { escapeHtml } from '../utils/sanitize.js';
import { buildSpotPopupHtml, attachPopupImageFallback } from '../utils/mapMarkers.js';
import { AIRPORT_BY_CODE } from '../utils/airports.js';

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
  onSelectAirport,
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
  const effectiveStyleKeyRef = useRef(effectiveStyleKey);
  useEffect(() => {
    effectiveStyleKeyRef.current = effectiveStyleKey;
  }, [effectiveStyleKey]);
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

  const onSelectAirportRef = useRef(onSelectAirport);
  useEffect(() => {
    onSelectAirportRef.current = onSelectAirport;
  }, [onSelectAirport]);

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

  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  const selectedStationRef = useRef(selectedStation);
  useEffect(() => {
    selectedStationRef.current = selectedStation;
  }, [selectedStation]);

  const hoveredSpotIdRef = useRef(hoveredSpotId);
  useEffect(() => {
    hoveredSpotIdRef.current = hoveredSpotId;
  }, [hoveredSpotId]);

  const hasFallenBackStyleRef = useRef(false);
  const hasFallenBackOfflineRef = useRef(false);
  const tileErrorCountRef = useRef(0);
  const themeRef = useRef(theme);
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);
  const [mapRetryCount, setMapRetryCount] = useState(0);
  const [contextLost, setContextLost] = useState(false);

  // 統一於 style.load 或初始化完成時掛載所有自訂 WebGL GeoJSON 圖層
  const attachCustomLayers = (map) =>
    attachCustomMapLayers(map, {
      walkingCirclesRef,
      routeLineRef,
      spotsGeoJsonRef,
      hoveredSpotIdRef,
      appliedStyleKeyRef
    });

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

    const currentStyleKey = effectiveStyleKeyRef.current;
    appliedStyleKeyRef.current = currentStyleKey;
    const provider = MAPLIBRE_STYLE_PROVIDERS[currentStyleKey] || MAPLIBRE_STYLE_PROVIDERS.ofm_liberty;
    let map;
    try {
      map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: provider.style,
        center: [139.7671, 35.6812],
        zoom: 11,
        attributionControl: false
      });
    } catch {
      queueMicrotask(() => setWebglError(true));
      return undefined;
    }

    mapRef.current = map;

    let userToggledAttrib = false;
    const collapseAttribOnMobile = () => {
      if (userToggledAttrib || mapRef.current !== map || typeof window === 'undefined' || window.innerWidth > 860) return;
      const attribEl = map.getContainer?.()?.querySelector('.maplibregl-ctrl-attrib');
      if (attribEl && attribEl.classList.contains('maplibregl-compact')) {
        attribEl.classList.remove('maplibregl-compact-show');
        attribEl.setAttribute('open', '');
      }
    };
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    const attribBtn = map.getContainer?.()?.querySelector('.maplibregl-ctrl-attrib-button');
    if (attribBtn) {
      attribBtn.addEventListener('click', () => {
        userToggledAttrib = true;
      });
    }
    collapseAttribOnMobile();
    map.on('style.load', () => {
      setTimeout(collapseAttribOnMobile, 0);
    });
    map.on('load', collapseAttribOnMobile);
    map.on('sourcedata', collapseAttribOnMobile);

    const openPopupAt = (lng, lat, htmlContent) => {
      if (popupRef.current) popupRef.current.remove();
      popupRef.current = new maplibregl.Popup({ maxWidth: '295px', offset: 14 })
        .setLngLat([lng, lat])
        .setHTML(htmlContent)
        .addTo(map);
      attachPopupImageFallback(popupRef.current);
    };

    map.on('style.load', () => {
      isStyleReadyRef.current = true;
      tileErrorCountRef.current = 0;
      attachCustomLayers(map);
    });

    // 若遠端向量圖資或國土地理院圖資連線失敗／離線，依序降級至「國土地理院」➔「內建日本離線輪廓圖資」
    map.on('error', (ev) => {
      const msg = String(ev?.error?.message || ev?.message || '');
      const isNetworkIssue =
        navigator.onLine === false ||
        /style|failed to fetch|network|timeout|load|tile/i.test(msg) ||
        ev?.sourceId === undefined ||
        ev?.sourceId === 'raster-base';
      if (!isNetworkIssue) return;

      if (!isStyleReadyRef.current && !hasFallenBackStyleRef.current && appliedStyleKeyRef.current !== 'gsi_pale' && navigator.onLine !== false) {
        hasFallenBackStyleRef.current = true;
        tileErrorCountRef.current = 0;
        const fallbackId = 'gsi_pale';
        appliedStyleKeyRef.current = fallbackId;
        setUserSelectedStyle(fallbackId);
        map.setStyle(MAPLIBRE_STYLE_PROVIDERS[fallbackId].style);
        onNotifyRef.current?.('預設 3D 圖資連線逾時，已自動切換為日本官方國土地理院備援圖資');
        return;
      }

      if (ev?.sourceId === 'raster-base' || ev?.sourceId === 'openmaptiles') {
        tileErrorCountRef.current += 1;
      }
      const isGsiOrStartupTileFailure =
        !isStyleReadyRef.current ||
        (appliedStyleKeyRef.current === 'gsi_pale' && tileErrorCountRef.current >= 6);
      const shouldUseOfflineFallback =
        !hasFallenBackOfflineRef.current &&
        appliedStyleKeyRef.current !== 'offline_geojson' &&
        (navigator.onLine === false || isGsiOrStartupTileFailure);

      if (shouldUseOfflineFallback) {
        hasFallenBackOfflineRef.current = true;
        appliedStyleKeyRef.current = 'offline_geojson';
        isStyleReadyRef.current = false;
        map.setStyle(buildOfflineFallbackStyle(themeRef.current === 'dark'));
        onNotifyRef.current?.('目前無法連線外部圖磚，已啟用內建日本極簡向量輪廓圖資（離線導覽可正常使用）');
      }
    });

    // WebGL 記憶體回收保護（手機切回瀏覽器分頁常見 context lost）
    const canvasEl = typeof map.getCanvas === 'function' ? map.getCanvas() : null;
    const handleContextLost = (ev) => {
      if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
      isStyleReadyRef.current = false;
      try {
        if (appliedStyleKeyRef.current === 'offline_geojson') {
          map.setStyle(buildOfflineFallbackStyle(themeRef.current === 'dark'));
        } else {
          const curProvider = MAPLIBRE_STYLE_PROVIDERS[appliedStyleKeyRef.current] || MAPLIBRE_STYLE_PROVIDERS.gsi_pale;
          map.setStyle(curProvider.style);
        }
        map.resize();
      } catch {
        setWebglError(true);
      }
    };
    if (canvasEl) {
      canvasEl.addEventListener('webglcontextlost', handleContextLost);
      canvasEl.addEventListener('webglcontextrestored', handleContextRestored);
    }

    // 監聽容器實際尺寸變化（解決手機網址列伸縮、旋轉與抽屜切換造成地圖裁切空白）
    const containerNode = mapContainerRef.current;
    let resizeObserver = null;
    let resizeTimer = null;
    if (typeof ResizeObserver !== 'undefined' && containerNode) {
      resizeObserver = new ResizeObserver(() => {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          mapRef.current?.resize();
        }, 90);
      });
      resizeObserver.observe(containerNode);
    }

    const handleClusterFeatureClick = async (feature) => {
      if (!feature) return;
      const clusterId = feature.properties?.cluster_id;
      const source = map.getSource('spots-source');
      if (!source || clusterId === undefined) return;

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

          const header = document.createElement('div');
          header.className = 'cluster-popup-header';
          header.textContent = `📍 此處共有 ${spotsInCluster.length} 處地標`;
          container.appendChild(header);

          spotsInCluster.forEach((s) => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'cluster-popup-item';
            const walkMins = Number(s.walkMinutes);
            const subInfo = Number.isFinite(walkMins) && walkMins > 0
              ? `${escapeHtml(s.brand || s.category)} · 步行約 ${walkMins} 分`
              : `${escapeHtml(s.brand || s.category)}${s.nearestStation ? ` · ${escapeHtml(s.nearestStation)}` : ''}`;
            item.innerHTML = `
              <div class="cluster-popup-item-title">${escapeHtml(s.name)}</div>
              <div class="cluster-popup-item-meta">
                <span>${subInfo}</span>
                <span class="cluster-popup-item-link">查看 ›</span>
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
    };

    const handleUnclusteredFeatureClick = (feature) => {
      if (!feature) return;
      const spot = spotsByIdRef.current.get(feature.properties?.id);
      if (!spot) return;
      openPopupAt(spot.lng, spot.lat, buildSpotPopupHtml(spot, selectedStationRef.current));
      onSelectSpotRef.current?.(spot);
    };

    const setCursor = (c) => {
      const canvas = map.getCanvas();
      if (canvas && !isPinDropModeRef.current) canvas.style.cursor = c;
    };
    map.on('mouseenter', 'clusters', () => setCursor('pointer'));
    map.on('mouseleave', 'clusters', () => setCursor(''));
    map.on('mouseenter', 'unclustered-point', () => setCursor('pointer'));
    map.on('mouseleave', 'unclustered-point', () => setCursor(''));
    map.on('mouseenter', 'tw-airports-circle', () => setCursor('pointer'));
    map.on('mouseleave', 'tw-airports-circle', () => setCursor(''));

    // 統一地圖點擊分派（含 ±7px 觸控容錯，防止觸控／滑鼠微偏點擊無反應）
    map.on('click', (e) => {
      setShowLayerMenu(false);
      if (isPinDropModeRef.current && e?.lngLat) {
        setIsPinDropMode(false);
        onRequestManualPinRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng });
        return;
      }
      if (!e?.point) return;
      const queryLayers = ['clusters', 'unclustered-point', 'tw-airports-circle'].filter((id) => map.getLayer(id));
      if (queryLayers.length === 0) return;

      const layerPriority = { clusters: 0, 'unclustered-point': 1, 'tw-airports-circle': 2 };
      const pickHighestPriority = (features) => {
        if (!features || features.length === 0) return null;
        return [...features].sort(
          (a, b) => (layerPriority[a.layer?.id] ?? 99) - (layerPriority[b.layer?.id] ?? 99)
        )[0];
      };
      let hits = map.queryRenderedFeatures(e.point, { layers: queryLayers });
      let target = pickHighestPriority(hits);
      if (!target) {
        const tol = 7;
        hits = map.queryRenderedFeatures(
          [
            [e.point.x - tol, e.point.y - tol],
            [e.point.x + tol, e.point.y + tol]
          ],
          { layers: queryLayers }
        );
        target = pickHighestPriority(hits);
      }
      if (!target) return;
      if (target.layer?.id === 'tw-airports-circle') {
        const code = target.properties?.code;
        const ap = AIRPORT_BY_CODE[code];
        if (ap && onSelectAirportRef.current) {
          popupRef.current?.remove();
          onSelectAirportRef.current(ap);
        }
        return;
      }
      if (target.layer?.id === 'clusters' || target.properties?.point_count !== undefined) {
        void handleClusterFeatureClick(target);
      } else {
        handleUnclusteredFeatureClick(target);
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
      if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('.maplibregl-marker, .maplibregl-popup')) {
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
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      if (canvasEl) {
        canvasEl.removeEventListener('webglcontextlost', handleContextLost);
        canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);
      }
      cancelLongPress();
      containerEl.removeEventListener('mousedown', handleMouseDown);
      containerEl.removeEventListener('touchstart', handleTouchStart);
      containerEl.removeEventListener('touchmove', handleTouchMove);
      containerEl.removeEventListener('touchend', cancelLongPress);
      containerEl.removeEventListener('touchcancel', cancelLongPress);
      stationMarkerRef.current?.remove();
      stationMarkerRef.current = null;
      externalMarkersRef.current.forEach((m) => m.remove());
      externalMarkersRef.current = [];
      routeMarkersRef.current.forEach((m) => m.remove());
      routeMarkersRef.current = [];
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
      isStyleReadyRef.current = false;
    };
  }, [mapRetryCount]);

  // 2. Switch Style Dynamically (skip initial mount duplicate setStyle)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || effectiveStyleKey === appliedStyleKeyRef.current) return;
    appliedStyleKeyRef.current = effectiveStyleKey;
    isStyleReadyRef.current = false;
    const provider = MAPLIBRE_STYLE_PROVIDERS[effectiveStyleKey] || MAPLIBRE_STYLE_PROVIDERS.ofm_liberty;
    map.setStyle(provider.style);
  }, [effectiveStyleKey]);

  // 3-10. Sync MapLibre sources, markers, route polyline & selected popup
  useMapOverlays({
    mapRef,
    popupRef,
    isStyleReadyRef,
    spotsByIdRef,
    spotsGeoJsonRef,
    walkingCirclesRef,
    routeLineRef,
    stationMarkerRef,
    externalMarkersRef,
    routeMarkersRef,
    userMarkerRef,
    onSelectSpotRef,
    onSelectExternalPinRef,
    selectedStationRef,
    spots,
    selectedSpot,
    selectedStation,
    externalPin,
    externalPins,
    routeSpots,
    hoveredSpotId,
    userLocation,
    isNearbyMode,
    nearbyRadius,
    mapRetryCount
  });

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
    if (isLocating) return;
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
        <>
          <div id="maplibre-map" ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
          {contextLost && (
            <div className="map-webgl-fallback" style={{ position: 'absolute', inset: 0, zIndex: 1050 }}>
              <h4>地圖畫面已因背景省電暫停</h4>
              <p>手機切換分頁或記憶體釋放後暫時休眠，點擊下方按鈕即可立即恢復地圖顯示。</p>
              <button
                type="button"
                className="btn-action btn-primary"
                onClick={() => {
                  setContextLost(false);
                  if (mapRef.current) {
                    try {
                      mapRef.current.remove();
                    } catch {
                      // ignore
                    }
                    mapRef.current = null;
                  }
                  setMapRetryCount((c) => c + 1);
                }}
              >
                重新恢復地圖
              </button>
            </div>
          )}
        </>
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

      <MapFloatingControls
        showLayerMenu={showLayerMenu}
        onToggleLayerMenu={() => setShowLayerMenu((prev) => !prev)}
        onCloseLayerMenu={() => setShowLayerMenu(false)}
        effectiveStyleKey={effectiveStyleKey}
        onSelectStyle={(styleId) => {
          hasFallenBackStyleRef.current = false;
          hasFallenBackOfflineRef.current = false;
          tileErrorCountRef.current = 0;
          setUserSelectedStyle(styleId);
          setShowLayerMenu(false);
          const map = mapRef.current;
          if (map && styleId !== appliedStyleKeyRef.current && styleId === effectiveStyleKey) {
            appliedStyleKeyRef.current = styleId;
            isStyleReadyRef.current = false;
            const provider = MAPLIBRE_STYLE_PROVIDERS[styleId] || MAPLIBRE_STYLE_PROVIDERS.ofm_liberty;
            map.setStyle(provider.style);
          }
        }}
        is3DMode={is3DMode}
        onToggle3D={handleToggle3D}
        onResetNorth={handleResetNorth}
        isPinDropMode={isPinDropMode}
        onTogglePinDrop={() => setIsPinDropMode((prev) => !prev)}
        hasManualPinHandler={Boolean(onRequestManualPin)}
        isLocating={isLocating}
        onLocateMe={handleLocateMe}
        onResetJapan={handleResetJapan}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
      />
    </div>
  );
}
