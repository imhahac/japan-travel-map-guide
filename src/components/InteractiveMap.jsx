import React, { useEffect, useRef, useState } from 'react';
import L from '../utils/leafletGlobal.js';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { Locate, RotateCcw, ZoomIn, ZoomOut, Layers, MapPinPlus } from 'lucide-react';
import { escapeHtml } from '../utils/sanitize.js';
import {
  TILE_PROVIDERS,
  createCustomPin,
  createStationPin,
  createExternalPin,
  buildSpotPopupHtml
} from '../utils/mapMarkers.js';

// Fix Leaflet default icon URL issues in Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png'
});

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
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const clusterGroupRef = useRef(null);
  const stationLayerRef = useRef(null);
  const externalLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const userLocationLayerRef = useRef(null);
  const markersMapRef = useRef(new Map());
  const lastHoveredElRef = useRef(null);

  const [userSelectedTile, setUserSelectedTile] = useState(null);
  const effectiveTileKey = userSelectedTile || (theme === 'dark' ? 'dark' : 'gsi_pale');
  const initialTileKeyRef = useRef(effectiveTileKey);
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isPinDropMode, setIsPinDropMode] = useState(false);
  const isPinDropModeRef = useRef(false);
  useEffect(() => {
    isPinDropModeRef.current = isPinDropMode;
  }, [isPinDropMode]);

  const onRequestManualPinRef = useRef(onRequestManualPin);
  useEffect(() => {
    onRequestManualPinRef.current = onRequestManualPin;
  }, [onRequestManualPin]);

  const onSelectSpotRef = useRef(onSelectSpot);
  useEffect(() => {
    onSelectSpotRef.current = onSelectSpot;
  }, [onSelectSpot]);

  const onSelectExternalPinRef = useRef(onSelectExternalPin);
  useEffect(() => {
    onSelectExternalPinRef.current = onSelectExternalPin;
  }, [onSelectExternalPin]);

  const onViewportChangeRef = useRef(onViewportChange);
  useEffect(() => {
    onViewportChangeRef.current = onViewportChange;
  }, [onViewportChange]);

  const selectedStationRef = useRef(selectedStation);
  useEffect(() => {
    selectedStationRef.current = selectedStation;
  }, [selectedStation]);

  // Expose imperative controls to parent component
  useEffect(() => {
    if (mapControlsRef) {
      mapControlsRef.current = {
        zoomIn: () => mapInstanceRef.current?.zoomIn(),
        zoomOut: () => mapInstanceRef.current?.zoomOut(),
        resetJapan: () => mapInstanceRef.current?.flyTo([36.2048, 138.2529], 6, { duration: 1 }),
        flyTo: (lat, lng, zoom = 15) => mapInstanceRef.current?.flyTo([lat, lng], zoom, { duration: 1.1 }),
        fitSpotsBounds: (targetSpots) => {
          const map = mapInstanceRef.current;
          if (!map || !targetSpots || targetSpots.length === 0) return;
          const valid = targetSpots.filter((s) => s.lat && s.lng);
          if (valid.length === 0) return;
          if (valid.length === 1) {
            map.flyTo([valid[0].lat, valid[0].lng], 16, { duration: 1 });
            return;
          }
          const bounds = L.latLngBounds(valid.slice(0, 500).map((s) => [s.lat, s.lng]));
          map.fitBounds(bounds, { padding: [60, 60], maxZoom: 15, animate: true, duration: 0.9 });
        },
        invalidateSize: () => {
          setTimeout(() => {
            mapInstanceRef.current?.invalidateSize({ animate: true });
          }, 320);
        }
      };
    }
  }, [mapControlsRef]);

  // 1. Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [35.6812, 139.7671],
      zoom: 11,
      zoomControl: false
    });

    const provider = TILE_PROVIDERS[initialTileKeyRef.current] || TILE_PROVIDERS.gsi_pale;
    const tileLayer = L.tileLayer(provider.url, {
      subdomains: provider.subdomains || 'abc',
      maxZoom: provider.maxZoom || 18,
      attribution: provider.attribution
    }).addTo(map);
    tileLayerRef.current = tileLayer;

    const cluster = L.markerClusterGroup({
      maxClusterRadius: 36,
      spiderfyOnMaxZoom: false,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      iconCreateFunction: function (c) {
        const count = c.getChildCount();
        let size = 42;
        let bgGrad = 'linear-gradient(135deg, #00489d, #1a68d1)';
        if (count > 25) {
          size = 48;
          bgGrad = 'linear-gradient(135deg, #1e3a8a, #00489d)';
        }
        if (count > 60) {
          size = 54;
          bgGrad = 'linear-gradient(135deg, #0f172a, #1e3a8a)';
        }
        return L.divIcon({
          html: `
            <div style="
              background: ${bgGrad};
              color: #ffffff;
              width: ${size}px;
              height: ${size}px;
              border-radius: 50%;
              border: 3px solid #ffffff;
              box-shadow: 0 4px 14px rgba(0, 72, 157, 0.45);
              display: flex;
              align-items: center;
              justify-content: center;
              font-weight: 800;
              font-size: 14px;
              font-family: inherit;
            ">${count}</div>
          `,
          className: 'custom-cluster-icon',
          iconSize: L.point(size, size)
        });
      }
    });

    cluster.on('clusterclick', function (a) {
      const m = mapInstanceRef.current;
      if (!m) return;

      const currentZoom = m.getZoom();
      const maxZoom = m.getMaxZoom();
      const bounds = a.layer.getBounds();
      const isIdenticalLocation = bounds.getNorthEast().equals(bounds.getSouthWest());

      if (currentZoom >= maxZoom || isIdenticalLocation) {
        const childMarkers = a.layer.getAllChildMarkers();
        const spotsInCluster = childMarkers.map((mk) => mk.__spotData).filter(Boolean);
        if (spotsInCluster.length > 0) {
          const container = document.createElement('div');
          container.className = 'cluster-popup-container';
          container.style.cssText = 'max-height: 270px; overflow-y: auto; padding: 4px; font-family: inherit; width: 250px;';

          const header = document.createElement('div');
          header.style.cssText = 'font-weight: 700; font-size: 13px; color: #00489d; padding-bottom: 6px; margin-bottom: 8px; border-bottom: 1.5px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between;';
          header.innerHTML = `<span>📍 此處共有 ${spotsInCluster.length} 處地標</span>`;
          container.appendChild(header);

          spotsInCluster.forEach((s) => {
            const item = document.createElement('div');
            item.style.cssText = 'padding: 8px 10px; margin-bottom: 6px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0; cursor: pointer; transition: all 0.15s ease;';
            item.onmouseenter = () => { item.style.background = '#e2e8f0'; };
            item.onmouseleave = () => { item.style.background = '#f8fafc'; };
            item.innerHTML = `
              <div style="font-weight: 700; font-size: 12px; color: #1e293b; margin-bottom: 2px;">${escapeHtml(s.name)}</div>
              <div style="font-size: 11px; color: #64748b; display: flex; align-items: center; justify-content: space-between;">
                <span>${escapeHtml(s.brand || s.category)} · 步行約 ${Number(s.walkMinutes) || 3} 分</span>
                <span style="color: #2563eb; font-weight: 600;">查看 ›</span>
              </div>
            `;
            item.onclick = (e) => {
              e.stopPropagation();
              m.closePopup();
              onSelectSpotRef.current?.(s);
            };
            container.appendChild(item);
          });

          L.popup({ offset: [0, -10], closeButton: true, className: 'cluster-custom-popup' })
            .setLatLng(a.latlng)
            .setContent(container)
            .openOn(m);
        }
      }
    });

    map.addLayer(cluster);
    clusterGroupRef.current = cluster;
    stationLayerRef.current = L.layerGroup().addTo(map);
    externalLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    userLocationLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    map.on('click', (e) => {
      setShowLayerMenu(false);
      if (isPinDropModeRef.current && e?.latlng) {
        setIsPinDropMode(false);
        onRequestManualPinRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    });

    // 桌機右鍵點擊插針（阻擋原生右鍵選單）
    map.on('contextmenu', (e) => {
      if (e?.originalEvent) e.originalEvent.preventDefault();
      if (e?.latlng) {
        onRequestManualPinRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    });

    // 手機／觸控 600ms 長按插針（iOS Safari 相容，位移 > 10px 或雙指縮放即取消）
    const containerEl = mapContainerRef.current;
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
        if (!touchStartPt || !mapInstanceRef.current) return;
        const rect = containerEl.getBoundingClientRect();
        const pt = L.point(touchStartPt.x - rect.left, touchStartPt.y - rect.top);
        const latlng = mapInstanceRef.current.containerPointToLatLng(pt);
        cancelLongPress();
        if (latlng) {
          onRequestManualPinRef.current?.({ lat: latlng.lat, lng: latlng.lng });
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
      if (!mapInstanceRef.current || !onViewportChangeRef.current) return;
      const b = mapInstanceRef.current.getBounds();
      const c = mapInstanceRef.current.getCenter();
      if (b && c) {
        onViewportChangeRef.current({
          north: b.getNorth(),
          south: b.getSouth(),
          east: b.getEast(),
          west: b.getWest(),
          center: { lat: c.lat, lng: c.lng },
          zoom: mapInstanceRef.current.getZoom()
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
    map.whenReady(() => {
      setTimeout(emitViewport, 60);
    });

    return () => {
      if (moveTimer) clearTimeout(moveTimer);
      cancelLongPress();
      containerEl.removeEventListener('touchstart', handleTouchStart);
      containerEl.removeEventListener('touchmove', handleTouchMove);
      containerEl.removeEventListener('touchend', cancelLongPress);
      containerEl.removeEventListener('touchcancel', cancelLongPress);
      map.off('moveend', handleMapMove);
      map.off('zoomend', handleMapMove);
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // 2. Switch Tile Layers Dynamically
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const provider = TILE_PROVIDERS[effectiveTileKey] || TILE_PROVIDERS.gsi_pale;
    tileLayerRef.current = L.tileLayer(provider.url, {
      subdomains: provider.subdomains || 'abc',
      maxZoom: provider.maxZoom || 18,
      attribution: provider.attribution
    }).addTo(map);
  }, [effectiveTileKey]);

  // 3. Render Spot Markers (Batch addLayers + Lazy XSS-Safe Popup)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const cluster = clusterGroupRef.current;
    if (!map || !cluster) return;

    cluster.clearLayers();
    markersMapRef.current.clear();
    if (spots.length === 0) {
      map.closePopup();
      return;
    }

    const batchMarkers = [];
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i];
      if (!spot.lat || !spot.lng) continue;

      const marker = L.marker([spot.lat, spot.lng], {
        icon: createCustomPin(spot),
        title: spot.name
      });
      marker.__spotData = spot;
      marker.bindPopup(() => buildSpotPopupHtml(spot, selectedStationRef.current), { maxWidth: 290 });
      marker.on('click', () => {
        onSelectSpotRef.current?.(spot);
      });

      batchMarkers.push(marker);
      markersMapRef.current.set(spot.id, marker);
    }

    if (batchMarkers.length > 0) {
      cluster.addLayers(batchMarkers);
    }
  }, [spots]);

  // 4. Handle Station Focus & Walking Radius Circles
  useEffect(() => {
    const map = mapInstanceRef.current;
    const stationLayer = stationLayerRef.current;
    if (!map || !stationLayer) return;

    stationLayer.clearLayers();

    if (selectedStation && selectedStation.lat && selectedStation.lng) {
      const pos = [selectedStation.lat, selectedStation.lng];

      const stMarker = L.marker(pos, {
        icon: createStationPin(),
        zIndexOffset: 1000
      });
      stMarker.bindPopup(`
        <div style="font-family: inherit; padding: 6px; text-align: center;">
          <div style="font-size: 11px; color: #b45309; font-weight: 700;">主要樞紐車站</div>
          <div style="font-size: 17px; font-weight: 800; color: #0f172a;">${escapeHtml(selectedStation.name)}</div>
          <div style="font-size: 12px; color: #64748b; margin-top: 4px;">生活圈內有 ${Number(selectedStation.count) || 0} 間周邊飯店 / 店家</div>
        </div>
      `);
      stationLayer.addLayer(stMarker);

      L.circle(pos, {
        radius: 500,
        color: '#10b981',
        weight: 2.5,
        dashArray: '6, 6',
        fillColor: '#10b981',
        fillOpacity: 0.12
      }).bindTooltip('500m 步行約 6 分鐘', { permanent: false, direction: 'top' }).addTo(stationLayer);

      L.circle(pos, {
        radius: 1000,
        color: '#f59e0b',
        weight: 2,
        dashArray: '5, 5',
        fillColor: '#f59e0b',
        fillOpacity: 0.06
      }).bindTooltip('1000m 步行約 12 分鐘', { permanent: false, direction: 'top' }).addTo(stationLayer);

      map.flyTo(pos, 15, { duration: 1.2 });
    }
  }, [selectedStation]);

  // 4b. Handle External Unlisted Place Pins (Multi-pin numbered view + Single focused 500m/1km circle)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const externalLayer = externalLayerRef.current;
    if (!map || !externalLayer) return;

    externalLayer.clearLayers();

    const pinsToRender = [];
    const seenIds = new Set();
    if (Array.isArray(externalPins) && externalPins.length > 0) {
      externalPins.forEach((p) => {
        if (p && typeof p.lat === 'number' && typeof p.lng === 'number' && !seenIds.has(p.id)) {
          seenIds.add(p.id);
          pinsToRender.push(p);
        }
      });
    }
    if (
      externalPin &&
      typeof externalPin.lat === 'number' &&
      typeof externalPin.lng === 'number' &&
      !seenIds.has(externalPin.id)
    ) {
      pinsToRender.push(externalPin);
    }

    const isMultiMode = pinsToRender.length > 1;
    pinsToRender.forEach((place, idx) => {
      const isFocused = Boolean(externalPin && externalPin.id === place.id) || !isMultiMode;
      const marker = L.marker([place.lat, place.lng], {
        icon: createExternalPin(isMultiMode ? idx + 1 : null, isFocused),
        zIndexOffset: isFocused ? 1060 : 1040
      });
      marker.bindPopup(`
        <div style="font-family: inherit; padding: 6px; text-align: center; max-width: 240px;">
          <div style="font-size: 11px; color: #7c3aed; font-weight: 700;">🌐 線上查詢地點${isMultiMode ? ` #${idx + 1}` : '（未收錄）'}</div>
          <div style="font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px;">${escapeHtml(place.name)}</div>
          ${place.address ? `<div style="font-size: 11px; color: #64748b; margin-top: 4px;">${escapeHtml(place.address)}</div>` : ''}
        </div>
      `);
      marker.on('click', () => {
        onSelectExternalPinRef.current?.(place);
      });
      externalLayer.addLayer(marker);
    });

    // 僅對單一焦點外部地標繪製 500m / 1km 光圈，避免多點模式光圈重疊
    if (externalPin && typeof externalPin.lat === 'number' && typeof externalPin.lng === 'number') {
      const pos = [externalPin.lat, externalPin.lng];
      L.circle(pos, {
        radius: 500,
        color: '#7c3aed',
        weight: 2.2,
        dashArray: '6, 6',
        fillColor: '#7c3aed',
        fillOpacity: 0.1
      }).bindTooltip('距此地標 500m（步行約 6 分鐘）', { permanent: false, direction: 'top' }).addTo(externalLayer);

      L.circle(pos, {
        radius: 1000,
        color: '#a855f7',
        weight: 1.8,
        dashArray: '5, 5',
        fillColor: '#a855f7',
        fillOpacity: 0.05
      }).bindTooltip('距此地標 1000m（步行約 12 分鐘）', { permanent: false, direction: 'top' }).addTo(externalLayer);
    }
  }, [externalPin, externalPins]);

  // 5. Handle Spot Selection & Zoom
  useEffect(() => {
    const map = mapInstanceRef.current;
    const cluster = clusterGroupRef.current;
    if (!map || !cluster || !selectedSpot) return;

    const marker = markersMapRef.current.get(selectedSpot.id);
    if (marker) {
      cluster.zoomToShowLayer(marker, () => {
        marker.openPopup();
      });
    } else if (!selectedSpot.isExternal && selectedSpot.lat && selectedSpot.lng) {
      // 外部地點由 handleSelectExternalSpot 統一以 zoom 15 飛往（確保 500m 光圈完整呈現，避免雙重 flyTo 衝突）
      map.flyTo([selectedSpot.lat, selectedSpot.lng], 16, { duration: 1 });
    }
  }, [selectedSpot]);

  // 6. Cluster-Safe Card Hover <-> Map Marker Highlight Sync
  useEffect(() => {
    if (lastHoveredElRef.current) {
      lastHoveredElRef.current.classList.remove('marker-hovered', 'cluster-hovered');
      lastHoveredElRef.current = null;
    }

    const cluster = clusterGroupRef.current;
    if (!hoveredSpotId || !cluster) return;

    const marker = markersMapRef.current.get(hoveredSpotId);
    if (!marker) return;

    const visibleParent = typeof cluster.getVisibleParent === 'function'
      ? cluster.getVisibleParent(marker)
      : marker;

    if (!visibleParent) return;
    const el = typeof visibleParent.getElement === 'function' ? visibleParent.getElement() : null;
    if (!el) return;

    if (visibleParent === marker) {
      el.classList.add('marker-hovered');
    } else {
      el.classList.add('cluster-hovered');
    }
    lastHoveredElRef.current = el;

    return () => {
      if (lastHoveredElRef.current) {
        lastHoveredElRef.current.classList.remove('marker-hovered', 'cluster-hovered');
        lastHoveredElRef.current = null;
      }
    };
  }, [hoveredSpotId]);

  // 7. Render User GPS Location & Nearby 500m/1km Walking Radius Circles
  useEffect(() => {
    const map = mapInstanceRef.current;
    const locLayer = userLocationLayerRef.current;
    if (!map || !locLayer) return;

    locLayer.clearLayers();

    if (userLocation && typeof userLocation.lat === 'number' && typeof userLocation.lng === 'number') {
      const pos = [userLocation.lat, userLocation.lng];

      L.circleMarker(pos, {
        radius: 9,
        color: '#ffffff',
        weight: 3,
        fillColor: '#2563eb',
        fillOpacity: 1
      }).bindTooltip('您的目前位置', { direction: 'top' }).addTo(locLayer);

      if (isNearbyMode) {
        L.circle(pos, {
          radius: 500,
          color: '#10b981',
          weight: 2.2,
          dashArray: '6, 6',
          fillColor: '#10b981',
          fillOpacity: 0.1
        }).bindTooltip('距我 500m（步行約 6 分鐘）', { permanent: false, direction: 'top' }).addTo(locLayer);

        if (nearbyRadius >= 1000) {
          L.circle(pos, {
            radius: 1000,
            color: '#f59e0b',
            weight: 1.8,
            dashArray: '5, 5',
            fillColor: '#f59e0b',
            fillOpacity: 0.05
          }).bindTooltip('距我 1km（步行約 12 分鐘）', { permanent: false, direction: 'top' }).addTo(locLayer);
        }

        if (nearbyRadius > 1000) {
          L.circle(pos, {
            radius: nearbyRadius,
            color: '#2563eb',
            weight: 1.5,
            dashArray: '4, 6',
            fillColor: '#3b82f6',
            fillOpacity: 0.03
          }).addTo(locLayer);
        }
      } else {
        L.circle(pos, {
          radius: Math.min(200, userLocation.accuracy || 120),
          color: '#2563eb',
          weight: 1,
          fillColor: '#3b82f6',
          fillOpacity: 0.14
        }).addTo(locLayer);
      }
    }
  }, [userLocation, isNearbyMode, nearbyRadius]);

  // 8. v0.4.0: Render Itinerary Route Polyline & Numbered Waypoints
  useEffect(() => {
    const map = mapInstanceRef.current;
    const routeLayer = routeLayerRef.current;
    if (!map || !routeLayer) return;

    routeLayer.clearLayers();
    const valid = (routeSpots || []).filter((s) => s && typeof s.lat === 'number' && typeof s.lng === 'number');
    if (valid.length < 2) return;

    const latlngs = valid.map((s) => [s.lat, s.lng]);
    L.polyline(latlngs, {
      color: '#7c3aed',
      weight: 3.5,
      opacity: 0.82,
      dashArray: '8, 7'
    }).addTo(routeLayer);

    valid.forEach((s, idx) => {
      const badgeIcon = L.divIcon({
        className: 'route-waypoint-pin',
        html: `<div style="background:#7c3aed;color:#ffffff;width:24px;height:24px;border-radius:50%;border:2px solid #ffffff;box-shadow:0 2px 8px rgba(124,58,237,0.45);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;">${idx + 1}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });
      L.marker([s.lat, s.lng], { icon: badgeIcon, zIndexOffset: 980 })
        .bindTooltip(`${idx + 1}. ${escapeHtml(s.name)}`, { direction: 'top' })
        .on('click', () => onSelectSpotRef.current?.(s))
        .addTo(routeLayer);
    });
  }, [routeSpots]);

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn();
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut();
  const handleResetJapan = () => {
    mapInstanceRef.current?.flyTo([36.2048, 138.2529], 6, { duration: 1 });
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
        mapInstanceRef.current?.flyTo([latitude, longitude], 15, { duration: 1.1 });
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
      <div id="leaflet-map" ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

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
            title="切換地圖圖層樣式"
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
              width: '210px',
              zIndex: 1100,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.3rem'
            }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, padding: '0.2rem 0.5rem' }}>
                選擇地圖圖資
              </div>
              {Object.values(TILE_PROVIDERS).map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setUserSelectedTile(p.id);
                    setShowLayerMenu(false);
                  }}
                  style={{
                    background: effectiveTileKey === p.id ? 'var(--primary-light)' : 'transparent',
                    color: effectiveTileKey === p.id ? 'var(--primary)' : 'var(--text-main)',
                    border: 'none',
                    textAlign: 'left',
                    padding: '0.45rem 0.6rem',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: effectiveTileKey === p.id ? 700 : 500,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <span>{p.name}</span>
                  {effectiveTileKey === p.id && <span style={{ fontSize: '0.75rem' }}>✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>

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
