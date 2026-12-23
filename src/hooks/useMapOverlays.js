import { useEffect } from 'react';
import * as maplibregl from 'maplibre-gl';
import { escapeHtml } from '../utils/sanitize.js';
import { spotsToGeoJson, createGeoJsonCircle } from '../utils/mapGeoJson.js';
import {
  createStationPinElement,
  createExternalPinElement,
  createRouteWaypointElement,
  createUserGpsElement,
  buildSpotPopupHtml,
  attachPopupImageFallback
} from '../utils/mapMarkers.js';

const EMPTY_FC = { type: 'FeatureCollection', features: [] };

/**
 * 管理 MapLibre 地圖上的動態資料圖層、圓圈半徑、DOM 圖釘與彈窗連動
 */
export function useMapOverlays({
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
  mapRetryCount = 0
}) {
  // Update Spots WebGL Supercluster Source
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
  }, [spots, mapRef, popupRef, isStyleReadyRef, spotsByIdRef, spotsGeoJsonRef]);

  // Update Hover Highlight Filter on GPU
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isStyleReadyRef.current || !map.getLayer('unclustered-hover-ring')) return;
    map.setFilter('unclustered-hover-ring', [
      'all',
      ['!', ['has', 'point_count']],
      ['==', ['get', 'id'], hoveredSpotId || '']
    ]);
  }, [hoveredSpotId, mapRef, isStyleReadyRef]);

  // Update Walking Circles (Station + External + Nearby GPS)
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
  }, [selectedStation, externalPin, isNearbyMode, userLocation, nearbyRadius, mapRef, isStyleReadyRef, walkingCirclesRef]);

  // Station DOM Marker & FlyTo
  useEffect(() => {
    const map = mapRef.current;
    stationMarkerRef.current?.remove();
    stationMarkerRef.current = null;
    if (!map || !selectedStation || typeof selectedStation.lat !== 'number' || typeof selectedStation.lng !== 'number') return;

    const isAirport = Boolean(selectedStation.code);
    const popupHtml = isAirport
      ? `
      <div style="font-family: inherit; padding: 6px; text-align: center;">
        <div style="font-size: 11px; color: #2563eb; font-weight: 700;">台灣直飛機場</div>
        <div style="font-size: 16px; font-weight: 800; color: var(--text-main);">${escapeHtml(selectedStation.name)} (${escapeHtml(selectedStation.code)})</div>
        ${selectedStation.transitSummary ? `<div style="font-size: 11.5px; color: var(--text-muted); margin-top: 4px; line-height: 1.35;">${escapeHtml(selectedStation.transitSummary)}</div>` : ''}
      </div>
    `
      : `
      <div style="font-family: inherit; padding: 6px; text-align: center;">
        <div style="font-size: 11px; color: var(--accent-amber, #b45309); font-weight: 700;">主要樞紐車站</div>
        <div style="font-size: 17px; font-weight: 800; color: var(--text-main);">${escapeHtml(selectedStation.name)}</div>
        <div style="font-size: 12px; color: var(--text-muted); margin-top: 4px;">生活圈內有 ${Number(selectedStation.count) || 0} 間周邊飯店 / 店家</div>
      </div>
    `;
    const popup = new maplibregl.Popup({ offset: 22 }).setHTML(popupHtml);

    stationMarkerRef.current = new maplibregl.Marker({ element: createStationPinElement() })
      .setLngLat([selectedStation.lng, selectedStation.lat])
      .setPopup(popup)
      .addTo(map);

    map.flyTo({ center: [selectedStation.lng, selectedStation.lat], zoom: isAirport ? 11 : 15, duration: 1100 });
  }, [selectedStation, mapRef, stationMarkerRef, mapRetryCount]);

  // External Place DOM Markers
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

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([place.lng, place.lat])
        .addTo(map);
      externalMarkersRef.current.push(marker);
    });
  }, [externalPin, externalPins, mapRef, externalMarkersRef, onSelectExternalPinRef, mapRetryCount]);

  // User GPS DOM Marker
  useEffect(() => {
    const map = mapRef.current;
    userMarkerRef.current?.remove();
    userMarkerRef.current = null;
    if (!map || !userLocation || typeof userLocation.lat !== 'number' || typeof userLocation.lng !== 'number') return;

    userMarkerRef.current = new maplibregl.Marker({ element: createUserGpsElement() })
      .setLngLat([userLocation.lng, userLocation.lat])
      .addTo(map);
  }, [userLocation, mapRef, userMarkerRef, mapRetryCount]);

  // Route Polyline & Numbered Waypoint DOM Markers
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
  }, [routeSpots, mapRef, isStyleReadyRef, routeLineRef, routeMarkersRef, onSelectSpotRef, mapRetryCount]);

  // Focus Selected Spot & Open Popup
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!selectedSpot) {
      popupRef.current?.remove();
      return;
    }
    if (typeof selectedSpot.lat !== 'number' || typeof selectedSpot.lng !== 'number') return;

    if (!selectedSpot.isExternal) {
      const targetZoom = typeof map.getZoom === 'function' ? Math.max(map.getZoom(), 16) : 16;
      map.flyTo({ center: [selectedSpot.lng, selectedSpot.lat], zoom: targetZoom, duration: 950 });
    }
    if (popupRef.current) popupRef.current.remove();
    popupRef.current = new maplibregl.Popup({ maxWidth: '295px', offset: 14 })
      .setLngLat([selectedSpot.lng, selectedSpot.lat])
      .setHTML(buildSpotPopupHtml(selectedSpot, selectedStationRef.current))
      .addTo(map);
    attachPopupImageFallback(popupRef.current);
  }, [selectedSpot, mapRef, popupRef, selectedStationRef, mapRetryCount]);
}
